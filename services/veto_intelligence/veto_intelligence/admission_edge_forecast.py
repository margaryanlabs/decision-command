from __future__ import annotations

import asyncio
import math
import time
from dataclasses import asdict, dataclass
from typing import Mapping

import asyncpg


ADMISSION_MODEL_VERSION = "admission-v0.3-empirical-edge"
ADMISSION_COHORT_SHADOW_VERSION = "admission-v0.4-cohort-shadow"
EDGE_TRAINING_MODEL_VERSION = ADMISSION_MODEL_VERSION
EMPIRICAL_EDGE_VERSION = "empirical-admission-edge-v2"
COHORT_EDGE_VERSION = "empirical-admission-cohort-v2"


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
class CohortEdgeForecast:
    available: bool
    market_edge_bps: float | None
    directional_edge_bps: float | None
    sample_size: int
    mean_gross_bps: float | None
    median_gross_bps: float | None
    lower_95_bps: float | None
    regime: str
    direction: str
    crowding_bucket: float
    positioning_bucket: float
    reason: str
    methodology_version: str = COHORT_EDGE_VERSION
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


@dataclass(frozen=True, slots=True)
class _CohortStats:
    symbol: str
    regime: str
    direction: str
    crowding_bucket: float
    positioning_bucket: float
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


def forecast_from_cohort_stats(
    stats: _CohortStats | None,
    *,
    direction: str,
    minimum_sample: int,
    regime: str,
    crowding_bucket: float,
    positioning_bucket: float,
    cache_warming: bool = False,
) -> CohortEdgeForecast:
    normalized = direction.lower()
    if normalized not in {"long", "short"}:
        raise ValueError("direction must be long or short")
    if stats is None:
        return CohortEdgeForecast(
            False,
            None,
            None,
            0,
            None,
            None,
            None,
            regime.upper(),
            normalized,
            crowding_bucket,
            positioning_bucket,
            "EMPIRICAL_COHORT_CACHE_WARMING" if cache_warming else "NO_MATCHING_COHORT_HISTORY",
        )
    lower = _lower_95(stats.mean_gross_bps, stats.sd_gross_bps, stats.sample_size)
    if stats.sample_size < minimum_sample or lower is None:
        return CohortEdgeForecast(
            False,
            None,
            None,
            stats.sample_size,
            stats.mean_gross_bps,
            stats.median_gross_bps,
            lower,
            stats.regime,
            normalized,
            stats.crowding_bucket,
            stats.positioning_bucket,
            "INSUFFICIENT_COHORT_SAMPLE",
        )
    conservative_directional = min(stats.median_gross_bps, lower)
    market_edge = conservative_directional if normalized == "long" else -conservative_directional
    return CohortEdgeForecast(
        True,
        round(market_edge, 4),
        round(conservative_directional, 4),
        stats.sample_size,
        round(stats.mean_gross_bps, 4),
        round(stats.median_gross_bps, 4),
        round(lower, 4),
        stats.regime,
        normalized,
        stats.crowding_bucket,
        stats.positioning_bucket,
        "OBSERVED_COHORT_COUNTERFACTUAL_EDGE",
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
        refresh_seconds: float = 300.0,
        lookback_hours: int = 24,
        outcome_maturity_seconds: int = 360,
        minimum_sample: int = 100,
        history_limit: int = 20_000,
    ) -> None:
        if history_limit < minimum_sample:
            raise ValueError("history_limit must be >= minimum_sample")
        self.refresh_seconds = refresh_seconds
        self.lookback_hours = lookback_hours
        self.outcome_maturity_seconds = outcome_maturity_seconds
        self.minimum_sample = minimum_sample
        self.history_limit = history_limit
        self._buckets: dict[tuple[str, str, str, float], _BucketStats] = {}
        self._cohort_buckets: dict[tuple[str, str, str, float, float], _CohortStats] = {}
        self._last_refresh = 0.0
        self._last_attempt = 0.0
        self._loaded_once = False
        self._refresh_task: asyncio.Task[None] | None = None

    def schedule_refresh(self, pool: asyncpg.Pool | None) -> None:
        if pool is None:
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
            f"source={EDGE_TRAINING_MODEL_VERSION} lookback={self.lookback_hours}h "
            f"min_sample={self.minimum_sample} history_limit={self.history_limit}"
        )
        task = asyncio.create_task(
            self._refresh(pool),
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

    def lookup_cohort(
        self,
        *,
        symbol: str,
        regime: str,
        direction: str,
        factors: Mapping[str, float],
    ) -> CohortEdgeForecast:
        crowding_bucket = strength_bucket(float(factors.get("crowding", 0.0)))
        positioning_bucket = strength_bucket(float(factors.get("positioning", 0.0)))
        key = (
            symbol.upper(),
            regime.upper(),
            direction.lower(),
            crowding_bucket,
            positioning_bucket,
        )
        stats = self._cohort_buckets.get(key)
        return forecast_from_cohort_stats(
            stats,
            direction=direction,
            minimum_sample=self.minimum_sample,
            regime=regime,
            crowding_bucket=crowding_bucket,
            positioning_bucket=positioning_bucket,
            cache_warming=not self._loaded_once,
        )

    async def _refresh(self, pool: asyncpg.Pool) -> None:
        started = time.monotonic()
        query = """
        with recent_raw as materialized (
          select symbol,regime,evidence,forward_return_bps,event_ts,id
            from veto.admission_replay_snapshots
           where model_version=$1
             and forward_return_bps is not null
             and resolved_at is not null
             and event_ts <= now() - ($2::int * interval '1 second')
             and event_ts >= now() - ($3::int * interval '1 hour')
           order by event_ts desc,id desc
           limit $5
        ),
        recent as materialized (
          select *
            from recent_raw
           where evidence->>'candidate_direction' in ('long','short')
             and (
               evidence->'hard_vetoes' is null
               or jsonb_typeof(evidence->'hard_vetoes') <> 'array'
               or jsonb_array_length(evidence->'hard_vetoes') = 0
             )
             and not (
               coalesce(evidence->'review_reasons', '[]'::jsonb)
               ? 'DEGRADED_MARKET_DATA'
             )
        ),
        base as materialized (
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
            floor((nullif(evidence#>>'{factors,crowding}','')::numeric) / 10.0) * 10.0 as crowding_bucket,
            floor((nullif(evidence#>>'{factors,positioning}','')::numeric) / 10.0) * 10.0 as positioning_bucket,
            case when evidence->>'candidate_direction'='long'
                 then forward_return_bps else -forward_return_bps end as gross_bps
          from recent
        ),
        coarse as (
          select 'coarse'::text as bucket_kind,
                 symbol,regime,direction,strength_bucket,
                 null::numeric as crowding_bucket,
                 null::numeric as positioning_bucket,
                 count(*)::int as sample_size,
                 avg(gross_bps)::double precision as mean_gross_bps,
                 percentile_cont(0.5) within group (order by gross_bps)::double precision as median_gross_bps,
                 stddev_samp(gross_bps)::double precision as sd_gross_bps
            from base
           group by symbol,regime,direction,strength_bucket
          having count(*) >= $4
        ),
        cohort as (
          select 'cohort'::text as bucket_kind,
                 symbol,regime,direction,
                 null::numeric as strength_bucket,
                 crowding_bucket,positioning_bucket,
                 count(*)::int as sample_size,
                 avg(gross_bps)::double precision as mean_gross_bps,
                 percentile_cont(0.5) within group (order by gross_bps)::double precision as median_gross_bps,
                 stddev_samp(gross_bps)::double precision as sd_gross_bps
            from base
           where crowding_bucket is not null
             and positioning_bucket is not null
           group by symbol,regime,direction,crowding_bucket,positioning_bucket
          having count(*) >= $4
        )
        select * from coarse
        union all
        select * from cohort
        """
        try:
            async with pool.acquire() as connection:
                rows = await connection.fetch(
                    query,
                    EDGE_TRAINING_MODEL_VERSION,
                    self.outcome_maturity_seconds,
                    self.lookback_hours,
                    self.minimum_sample,
                    self.history_limit,
                )
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            print(f"admission-edge refresh error: {type(exc).__name__}: {exc}")
            return

        refreshed: dict[tuple[str, str, str, float], _BucketStats] = {}
        cohort_refreshed: dict[tuple[str, str, str, float, float], _CohortStats] = {}
        for row in rows:
            if row["sd_gross_bps"] is None:
                continue
            if row["bucket_kind"] == "coarse" and row["strength_bucket"] is not None:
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
            elif (
                row["bucket_kind"] == "cohort"
                and row["crowding_bucket"] is not None
                and row["positioning_bucket"] is not None
            ):
                cohort = _CohortStats(
                    symbol=str(row["symbol"]).upper(),
                    regime=str(row["regime"]).upper(),
                    direction=str(row["direction"]).lower(),
                    crowding_bucket=float(row["crowding_bucket"]),
                    positioning_bucket=float(row["positioning_bucket"]),
                    sample_size=int(row["sample_size"]),
                    mean_gross_bps=float(row["mean_gross_bps"]),
                    median_gross_bps=float(row["median_gross_bps"]),
                    sd_gross_bps=float(row["sd_gross_bps"]),
                )
                cohort_refreshed[(
                    cohort.symbol,
                    cohort.regime,
                    cohort.direction,
                    cohort.crowding_bucket,
                    cohort.positioning_bucket,
                )] = cohort

        # Replace maps only after the full result was transformed successfully.
        # A transient empty/error refresh must never erase a known-good cache.
        if refreshed:
            self._buckets = refreshed
        if cohort_refreshed:
            self._cohort_buckets = cohort_refreshed
        self._loaded_once = True
        self._last_refresh = time.monotonic()
        print(
            "admission-edge refresh success "
            f"rows={len(rows)} buckets={len(refreshed)} cohorts={len(cohort_refreshed)} "
            f"latency_ms={int((time.monotonic() - started) * 1000)}"
        )
