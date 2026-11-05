from __future__ import annotations

import asyncio
import hashlib
import json
import math
import time
from dataclasses import asdict, dataclass, replace
from datetime import datetime, timezone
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
    # An AGGREGATE-CACHE receipt, not an independently attested digest of
    # raw source facts or a verifiable original model-training artifact.
    cache_aggregate_sha256: str | None = None
    cache_refreshed_at_utc: str | None = None
    cache_source_fact_count: int | None = None
    cache_latest_source_resolved_at_utc: str | None = None
    cache_latest_source_materialized_at_utc: str | None = None
    forecast_lookup_at_utc: str | None = None
    cache_attestation_level: str = "NOT_ATTESTED"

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
    # An AGGREGATE-CACHE receipt, not an independently attested digest of
    # raw source facts or a verifiable original model-training artifact.
    cache_aggregate_sha256: str | None = None
    cache_refreshed_at_utc: str | None = None
    cache_source_fact_count: int | None = None
    cache_latest_source_resolved_at_utc: str | None = None
    cache_latest_source_materialized_at_utc: str | None = None
    forecast_lookup_at_utc: str | None = None
    cache_attestation_level: str = "NOT_ATTESTED"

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



def _as_utc_string(value: object) -> str | None:
    if value is None:
        return None
    if not isinstance(value, datetime) or value.tzinfo is None:
        raise ValueError("Database source timestamp lacks timezone")
    return value.astimezone(timezone.utc).isoformat()


def _aggregate_cache_provenance(rows: list, kind: str) -> dict[str, object]:
    """Deterministic fingerprint of *aggregate rows actually loaded*.

    Deliberately NOT a cryptographic attestation of underlying source facts:
    distinct replay/source facts can yield identical aggregate statistics.
    The DB statement timestamp is metadata, not proof of original lookahead
    prevention. No private replay IDs are published here.
    """
    selected = [r for r in rows if r["bucket_kind"] == kind]
    if not selected:
        raise ValueError("Cannot attest an absent aggregate cache")
    fields = (
        "bucket_kind", "symbol", "regime", "direction",
        "strength_bucket", "crowding_bucket", "positioning_bucket",
        "sample_size", "mean_gross_bps", "median_gross_bps",
        "sd_gross_bps",
    )
    aggregates = sorted(
        [{key: (None if r[key] is None else float(r[key])
                if key.endswith("_bps") or key.endswith("_bucket")
                else int(r[key]) if key == "sample_size" else str(r[key]))
           for key in fields} for r in selected],
        key=lambda item: json.dumps(item, sort_keys=True, separators=(",", ":")),
    )
    sample = selected[0]
    # Aggregate metadata must be internally time-consistent. This is a
    # fail-closed hygiene check, NOT a source-fact-content proof.
    queried_at = sample["source_query_utc"]
    latest_resolved = sample["source_max_resolved_at"]
    latest_materialized = sample["source_max_materialized_at"]
    if (
        not isinstance(queried_at, datetime) or queried_at.tzinfo is None
        or not isinstance(latest_resolved, datetime) or latest_resolved.tzinfo is None
        or not isinstance(latest_materialized, datetime)
        or latest_materialized.tzinfo is None
        or int(sample["source_fact_count"]) < 1
    ):
        raise ValueError("Cannot time-verify aggregate cache refresh metadata")
    if latest_resolved > latest_materialized or latest_materialized > queried_at:
        raise ValueError("Aggregate source metadata violates point-in-time ordering")
    metadata = {
        "schema_version": "veto-admission-aggregate-cache-v1",
        "kind": kind,
        "training_model_version": EDGE_TRAINING_MODEL_VERSION,
        "aggregate_bucket_count": len(aggregates),
        "source_fact_count": int(sample["source_fact_count"]),
        "query_utc": _as_utc_string(sample["source_query_utc"]),
        "source_max_resolved_at_utc": _as_utc_string(
            sample["source_max_resolved_at"]),
        "source_max_materialized_at_utc": _as_utc_string(
            sample["source_max_materialized_at"]),
    }
    serialized = json.dumps(
        {"metadata": metadata, "aggregate_rows": aggregates},
        sort_keys=True, separators=(",", ":"), ensure_ascii=True,
        allow_nan=False,
    ).encode("utf-8")
    return {
        **metadata,
        "aggregate_sha256": hashlib.sha256(serialized).hexdigest(),
        "attestation_level": "AGGREGATE_ONLY_RAW_FACTS_UNATTESTED",
    }

class AdmissionEdgeForecaster:
    """Cached, counterfactual 5m edge estimator.

    It learns only from matured admission replay outcomes. The hot score path never
    waits for the refresh query; stale/missing cache data simply makes economics
    unobserved and admission fails closed.
    """

    def __init__(
        self,
        *,
        refresh_seconds: float = 900.0,
        initial_warmup_seconds: float = 90.0,
        lookback_hours: int = 24,
        outcome_maturity_seconds: int = 360,
        minimum_sample: int = 100,
        history_limit: int = 20_000,
    ) -> None:
        if history_limit < minimum_sample:
            raise ValueError("history_limit must be >= minimum_sample")
        if refresh_seconds <= 0:
            raise ValueError("refresh_seconds must be positive")
        if initial_warmup_seconds < 0:
            raise ValueError("initial_warmup_seconds must be non-negative")
        self.refresh_seconds = refresh_seconds
        self.initial_warmup_seconds = initial_warmup_seconds
        self._created_at = time.monotonic()
        self.lookback_hours = lookback_hours
        self.outcome_maturity_seconds = outcome_maturity_seconds
        self.minimum_sample = minimum_sample
        self.history_limit = history_limit
        self._buckets: dict[tuple[str, str, str, float], _BucketStats] = {}
        self._cohort_buckets: dict[tuple[str, str, str, float, float], _CohortStats] = {}
        self._last_refresh = 0.0
        self._last_attempt = 0.0
        self._loaded_once = False
        self._cache_provenance: dict[str, dict[str, object]] = {}
        self._refresh_task: asyncio.Task[None] | None = None

    def schedule_refresh(self, pool: asyncpg.Pool | None) -> None:
        if pool is None:
            return
        now = time.monotonic()
        # The first minute after worker boot belongs to live ingestion and the
        # safety/decision projections. Empirical history is fail-closed while
        # warming, so there is no reason to launch a 20k-row research aggregate
        # during the startup burst.
        if not self._loaded_once and now - self._created_at < self.initial_warmup_seconds:
            return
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

    def _annotate(self, forecast: EmpiricalEdgeForecast | CohortEdgeForecast, kind: str):
        snapshot = self._cache_provenance.get(kind)
        return replace(
            forecast,
            cache_aggregate_sha256=(
                str(snapshot["aggregate_sha256"]) if snapshot else None
            ),
            cache_refreshed_at_utc=(
                str(snapshot["query_utc"]) if snapshot else None
            ),
            cache_source_fact_count=(
                int(snapshot["source_fact_count"]) if snapshot else None
            ),
            cache_latest_source_resolved_at_utc=(
                str(snapshot["source_max_resolved_at_utc"])
                if snapshot and snapshot["source_max_resolved_at_utc"] else None
            ),
            cache_latest_source_materialized_at_utc=(
                str(snapshot["source_max_materialized_at_utc"])
                if snapshot and snapshot["source_max_materialized_at_utc"] else None
            ),
            forecast_lookup_at_utc=datetime.now(timezone.utc).isoformat(),
            cache_attestation_level=(
                "AGGREGATE_ONLY_RAW_FACTS_UNATTESTED"
                if snapshot else "NOT_ATTESTED"
            ),
        )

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
            return self._annotate(EmpiricalEdgeForecast(
                False, None, None, 0, None, None, None, regime.upper(),
                direction.lower(), bucket, reason,
            ), "coarse")
        return self._annotate(forecast_from_stats(
            stats,
            direction=direction,
            minimum_sample=self.minimum_sample,
        ), "coarse")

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
        return self._annotate(forecast_from_cohort_stats(
            stats,
            direction=direction,
            minimum_sample=self.minimum_sample,
            regime=regime,
            crowding_bucket=crowding_bucket,
            positioning_bucket=positioning_bucket,
            cache_warming=not self._loaded_once,
        ), "cohort")

    async def _refresh(self, pool: asyncpg.Pool) -> None:
        started = time.monotonic()
        query = """
        with recent as materialized (
          select symbol,regime,direction,strength_bucket,
                 crowding_bucket,positioning_bucket,gross_bps,event_ts,replay_id,
                 source_resolved_at,materialized_at
            from veto.admission_edge_training_facts
           where model_version=$1
             and event_ts <= now() - ($2::int * interval '1 second')
             and event_ts >= now() - ($3::int * interval '1 hour')
           order by event_ts desc,replay_id desc
           limit $5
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
            from recent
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
            from recent
           where crowding_bucket is not null
             and positioning_bucket is not null
           group by symbol,regime,direction,crowding_bucket,positioning_bucket
          having count(*) >= $4
        )
        select aggregated.*,
               provenance.source_fact_count,
               provenance.source_max_resolved_at,
               provenance.source_max_materialized_at,
               provenance.source_query_utc
        from (
          select * from coarse
          union all
          select * from cohort
        ) aggregated
        cross join (
          select count(*)::int as source_fact_count,
                 max(source_resolved_at) as source_max_resolved_at,
                 max(materialized_at) as source_max_materialized_at,
                 statement_timestamp() as source_query_utc
          from recent
        ) provenance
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
                    timeout=60,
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
            # Install the aggregate cache and its exact aggregate-fingerprint
            # together. If the source refresh failed, keep BOTH prior values.
            coarse_attestation = _aggregate_cache_provenance(rows, "coarse")
            self._buckets = refreshed
            self._cache_provenance["coarse"] = coarse_attestation
        if cohort_refreshed:
            cohort_attestation = _aggregate_cache_provenance(rows, "cohort")
            self._cohort_buckets = cohort_refreshed
            self._cache_provenance["cohort"] = cohort_attestation
        self._loaded_once = True
        self._last_refresh = time.monotonic()
        print(
            "admission-edge refresh success "
            f"rows={len(rows)} buckets={len(refreshed)} cohorts={len(cohort_refreshed)} "
            f"latency_ms={int((time.monotonic() - started) * 1000)}"
        )
