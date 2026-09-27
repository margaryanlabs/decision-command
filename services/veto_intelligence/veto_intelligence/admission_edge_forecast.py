from __future__ import annotations

import asyncio
import math
import time
from dataclasses import asdict, dataclass
from typing import Mapping

import asyncpg

from .db import _transaction_pool_dsn


ADMISSION_MODEL_VERSION = "admission-v0.3-empirical-edge"
EDGE_TRAINING_MODEL_VERSION = "admission-v0.2"
EMPIRICAL_EDGE_VERSION = "empirical-admission-edge-v1"


@dataclass(frozen=True, slots=True)
class EmpiricalEdgeForecast:
    available: bool
    market_edge_bps: float | None
    directional_edge_bps: float | None
    sample_size: int
    mean_gross_bps: float | None
    median_gross_bps: float | None
    lower_95_bps: float | None
    regime: str
    direction: str
    strength_bucket: float
    reason: str
    methodology_version: str = EMPIRICAL_EDGE_VERSION
    training_model_version: str = EDGE_TRAINING_MODEL_VERSION

    def to_dict(self) -> dict[str, object]:
        return asdict(self)


@dataclass(frozen=True, slots=True)
class _BucketStats:
    symbol: str
    regime: str
    direction: str
    strength_bucket: float
    sample_size: int
    mean_gross_bps: float
    median_gross_bps: float
    sd_gross_bps: float


def directional_strength(factors: Mapping[str, float]) -> float:
    return (
        0.34 * float(factors.get("microstructure", 0.0))
        + 0.18 * float(factors.get("crowding", 0.0))
        + 0.22 * float(factors.get("macro", 0.0))
        + 0.12 * float(factors.get("positioning", 0.0))
    )


def strength_bucket(value: float, *, width: float = 10.0) -> float:
    if width <= 0:
        raise ValueError("width must be positive")
    return math.floor(float(value) / width) * width


def _lower_95(mean_value: float, sd_value: float, sample_size: int) -> float | None:
    if sample_size < 2 or not math.isfinite(sd_value) or sd_value < 0:
        return None
    return mean_value - 1.96 * sd_value / math.sqrt(sample_size)


def forecast_from_stats(
    stats: _BucketStats | None,
    *,
    direction: str,
    minimum_sample: int,
) -> EmpiricalEdgeForecast:
    normalized = direction.lower()
    if normalized not in {"long", "short"}:
        raise ValueError("direction must be long or short")
    if stats is None:
        return EmpiricalEdgeForecast(
            False, None, None, 0, None, None, None, "UNKNOWN", normalized, 0.0,
            "NO_MATCHING_HISTORY",
        )
    lower = _lower_95(stats.mean_gross_bps, stats.sd_gross_bps, stats.sample_size)
    if stats.sample_size < minimum_sample or lower is None:
        return EmpiricalEdgeForecast(
            False, None, None, stats.sample_size, stats.mean_gross_bps,
            stats.median_gross_bps, lower, stats.regime, normalized,
            stats.strength_bucket, "INSUFFICIENT_EMPIRICAL_SAMPLE",
        )

    # The admission gate consumes a signed market-return forecast. Historical
    # observations are direction-normalized first, then mapped back to market sign.
    # Use the weaker of the median and 95% lower confidence bound so a few large
    # winners cannot manufacture admission edge.
    conservative_directional = min(stats.median_gross_bps, lower)
    market_edge = conservative_directional if normalized == "long" else -conservative_directional
    return EmpiricalEdgeForecast(
        True,
        round(market_edge, 4),
        round(conservative_directional, 4),
        stats.sample_size,
        round(stats.mean_gross_bps, 4),
        round(stats.median_gross_bps, 4),
        round(lower, 4),
        stats.regime,
        normalized,
        stats.strength_bucket,
        "OBSERVED_COUNTERFACTUAL_EDGE",
    )


class AdmissionEdgeForecaster:
    """Cached, counterfactual 5m edge estimator.

    It learns only from matured admission replay outcomes. The hot score path never
    waits for the refresh query; stale/missing cache data simply makes economics
    unobserved and admission fails closed.
    """

    def __init__(
        self,
        *,
        dsn: str | None = None,
        refresh_seconds: float = 300.0,
        lookback_hours: int = 24,
        outcome_maturity_seconds: int = 360,
        minimum_sample: int = 100,
    ) -> None:
        self.dsn = (dsn or "").strip()
        self.refresh_seconds = refresh_seconds
        self.lookback_hours = lookback_hours
        self.outcome_maturity_seconds = outcome_maturity_seconds
        self.minimum_sample = minimum_sample
        self._buckets: dict[tuple[str, str, str, float], _BucketStats] = {}
        self._last_refresh = 0.0
        self._last_attempt = 0.0
        self._loaded_once = False
        self._refresh_task: asyncio.Task[None] | None = None

    def schedule_refresh(self) -> None:
        if not self.dsn:
            return
        now = time.monotonic()
        if self._refresh_task is not None and not self._refresh_task.done():
            return
        if now - self._last_attempt < min(30.0, self.refresh_seconds):
            return
        if self._loaded_once and now - self._last_refresh < self.refresh_seconds:
            return
        self._last_attempt = now
        print(
            "admission-edge refresh start "
            f"lookback={self.lookback_hours}h min_sample={self.minimum_sample}"
        )
        task = asyncio.create_task(
            self._refresh(),
            name="veto-admission-edge-refresh",
        )
        task.add_done_callback(self._observe_refresh_result)
        self._refresh_task = task

    def _observe_refresh_result(self, task: asyncio.Task[None]) -> None:
        try:
            task.result()
        except asyncio.CancelledError:
            return
        except Exception as exc:
            print(
                "admission-edge refresh task error: "
                f"{type(exc).__name__}: {exc}"
            )

    async def close(self) -> None:
        task = self._refresh_task
        if task is not None and not task.done():
            task.cancel()
            await asyncio.gather(task, return_exceptions=True)
        self._refresh_task = None

    def lookup(
        self,
        *,
        symbol: str,
        regime: str,
        direction: str,
        factors: Mapping[str, float],
    ) -> EmpiricalEdgeForecast:
        bucket = strength_bucket(directional_strength(factors))
        key = (symbol.upper(), regime.upper(), direction.lower(), bucket)
        stats = self._buckets.get(key)
        if stats is None:
            reason = (
                "EMPIRICAL_EDGE_CACHE_WARMING"
                if not self._loaded_once
                else "NO_MATCHING_HISTORY"
            )
            return EmpiricalEdgeForecast(
                False, None, None, 0, None, None, None, regime.upper(),
                direction.lower(), bucket, reason,
            )
        return forecast_from_stats(
            stats,
            direction=direction,
            minimum_sample=self.minimum_sample,
        )

    async def _refresh(self) -> None:
        started = time.monotonic()
        runtime_dsn, transaction_pooler = _transaction_pool_dsn(self.dsn)
        statement_cache_size = 0 if transaction_pooler else 100
        query = """
        with base as (
          select
            symbol,
            regime,
            evidence->>'candidate_direction' as direction,
            floor((
              0.34 * coalesce(nullif(evidence#>>'{factors,microstructure}','')::numeric,0) +
              0.18 * coalesce(nullif(evidence#>>'{factors,crowding}','')::numeric,0) +
              0.22 * coalesce(nullif(evidence#>>'{factors,macro}','')::numeric,0) +
              0.12 * coalesce(nullif(evidence#>>'{factors,positioning}','')::numeric,0)
            ) / 10.0) * 10.0 as strength_bucket,
            case when evidence->>'candidate_direction'='long'
                 then forward_return_bps else -forward_return_bps end as gross_bps
          from veto.admission_replay_snapshots
          where model_version=$1
            and forward_return_bps is not null
            and resolved_at is not null
            and event_ts <= now() - ($2::int * interval '1 second')
            and event_ts >= now() - ($3::int * interval '1 hour')
            and evidence->>'candidate_direction' in ('long','short')
            and (
              evidence->'hard_vetoes' is null
              or jsonb_typeof(evidence->'hard_vetoes') <> 'array'
              or jsonb_array_length(evidence->'hard_vetoes') = 0
            )
            and not (
              coalesce(evidence->'review_reasons', '[]'::jsonb)
              ? 'DEGRADED_MARKET_DATA'
            )
        )
        select symbol,regime,direction,strength_bucket,count(*)::int as sample_size,
               avg(gross_bps)::double precision as mean_gross_bps,
               percentile_cont(0.5) within group (order by gross_bps)::double precision as median_gross_bps,
               stddev_samp(gross_bps)::double precision as sd_gross_bps
          from base
         group by symbol,regime,direction,strength_bucket
        having count(*) >= $4
        """
        connection: asyncpg.Connection | None = None
        try:
            connection = await asyncpg.connect(
                runtime_dsn,
                command_timeout=45,
                statement_cache_size=statement_cache_size,
            )
            print("admission-edge refresh connection acquired")
            rows = await connection.fetch(
                query,
                EDGE_TRAINING_MODEL_VERSION,
                self.outcome_maturity_seconds,
                self.lookback_hours,
                self.minimum_sample,
            )
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            print(f"admission-edge refresh error: {type(exc).__name__}: {exc}")
            return
        finally:
            if connection is not None:
                await connection.close()

        refreshed: dict[tuple[str, str, str, float], _BucketStats] = {}
        for row in rows:
            if row["sd_gross_bps"] is None:
                continue
            stats = _BucketStats(
                symbol=str(row["symbol"]).upper(),
                regime=str(row["regime"]).upper(),
                direction=str(row["direction"]).lower(),
                strength_bucket=float(row["strength_bucket"]),
                sample_size=int(row["sample_size"]),
                mean_gross_bps=float(row["mean_gross_bps"]),
                median_gross_bps=float(row["median_gross_bps"]),
                sd_gross_bps=float(row["sd_gross_bps"]),
            )
            refreshed[(stats.symbol, stats.regime, stats.direction, stats.strength_bucket)] = stats

        # Replace the map only after the full result was transformed successfully.
        # A transient empty/error refresh must never erase a known-good cache.
        if refreshed:
            self._buckets = refreshed
        self._loaded_once = True
        self._last_refresh = time.monotonic()
        print(
            "admission-edge refresh success "
            f"rows={len(rows)} buckets={len(refreshed)} "
            f"latency_ms={int((time.monotonic() - started) * 1000)}"
        )
