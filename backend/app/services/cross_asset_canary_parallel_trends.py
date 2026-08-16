from __future__ import annotations

from dataclasses import dataclass
from enum import Enum
from statistics import mean
from typing import Iterable

from app.services.cross_asset_canary_causal_attribution import CohortPeriodObservation


class ParallelTrendsState(str, Enum):
    PASS = "PASS"
    WATCH = "WATCH"
    FAIL = "FAIL"
    INSUFFICIENT = "INSUFFICIENT"
    CONTAMINATED = "CONTAMINATED"


@dataclass(frozen=True)
class ParallelTrendsResult:
    state: ParallelTrendsState
    control_slope_bps: float
    canary_slope_bps: float
    slope_gap_bps: float
    paired_pre_windows: int
    reason: str


def _slope(values: list[float]) -> float:
    n = len(values)
    if n < 2:
        return 0.0
    x_bar = (n - 1) / 2
    y_bar = mean(values)
    denom = sum((i - x_bar) ** 2 for i in range(n))
    return 0.0 if denom == 0 else sum((i - x_bar) * (v - y_bar) for i, v in enumerate(values)) / denom


def assess_parallel_trends(
    observations: Iterable[CohortPeriodObservation],
    *,
    min_pre_windows: int = 4,
    watch_slope_gap_bps: float = 0.30,
    fail_slope_gap_bps: float = 0.60,
) -> ParallelTrendsResult:
    buckets: dict[tuple[str, str, str], dict[str, CohortPeriodObservation]] = {}
    seen: set[tuple[str, str, str, str]] = set()
    for obs in observations:
        if obs.period != "PRE":
            continue
        if not obs.provenance_hash or obs.cohort not in {"CONTROL", "CANARY"}:
            return ParallelTrendsResult(ParallelTrendsState.CONTAMINATED, 0, 0, 0, 0, "invalid cohort/provenance")
        dup_key = (obs.window_id, obs.regime, obs.context_key, obs.cohort)
        if dup_key in seen:
            return ParallelTrendsResult(ParallelTrendsState.CONTAMINATED, 0, 0, 0, 0, "duplicate pre-period observation")
        seen.add(dup_key)
        buckets.setdefault((obs.window_id, obs.regime, obs.context_key), {})[obs.cohort] = obs

    pairs = [(key, cohorts["CONTROL"], cohorts["CANARY"]) for key, cohorts in buckets.items() if set(cohorts) == {"CONTROL", "CANARY"}]
    if len(pairs) < min_pre_windows:
        return ParallelTrendsResult(ParallelTrendsState.INSUFFICIENT, 0, 0, 0, len(pairs), "insufficient paired pre-period windows")

    pairs.sort(key=lambda x: x[0][0])
    control_slope = _slope([p[1].edge_bps for p in pairs])
    canary_slope = _slope([p[2].edge_bps for p in pairs])
    gap = abs(canary_slope - control_slope)
    if gap >= fail_slope_gap_bps:
        state, reason = ParallelTrendsState.FAIL, "pre-period trends are materially non-parallel"
    elif gap >= watch_slope_gap_bps:
        state, reason = ParallelTrendsState.WATCH, "pre-period trend gap requires conservative hold"
    else:
        state, reason = ParallelTrendsState.PASS, "pre-period trends are sufficiently parallel"
    return ParallelTrendsResult(state, control_slope, canary_slope, gap, len(pairs), reason)
