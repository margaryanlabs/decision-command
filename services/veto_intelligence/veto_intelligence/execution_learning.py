from __future__ import annotations

from dataclasses import dataclass
from statistics import mean
from typing import Iterable


EXECUTION_LEARNING_VERSION = "execution-learning-v1"


@dataclass(slots=True, frozen=True)
class ExecutionObservation:
    venue: str
    symbol: str
    side: str
    notional_usd: float
    predicted_cost_bps: float
    realized_cost_bps: float
    fill_ratio: float
    adverse_selection_bps: float
    market_regime: str
    utc_hour: int


@dataclass(slots=True, frozen=True)
class VenueExecutionPerformance:
    segment_key: str
    n: int
    mean_prediction_error_bps: float | None
    mean_realized_cost_bps: float | None
    mean_fill_ratio: float | None
    mean_adverse_selection_bps: float | None
    sample_status: str
    version: str = EXECUTION_LEARNING_VERSION


def size_bucket(notional_usd: float) -> str:
    if notional_usd < 25_000: return "LT25K"
    if notional_usd < 100_000: return "25_100K"
    if notional_usd < 250_000: return "100_250K"
    if notional_usd < 1_000_000: return "250K_1M"
    return "GE1M"


def hour_bucket(hour: int) -> str:
    h = int(hour) % 24
    if h < 6: return "UTC_00_06"
    if h < 12: return "UTC_06_12"
    if h < 18: return "UTC_12_18"
    return "UTC_18_24"


def segment_key(obs: ExecutionObservation) -> str:
    return "|".join((
        obs.venue.lower(),
        obs.symbol.upper(),
        size_bucket(obs.notional_usd),
        obs.market_regime.upper(),
        hour_bucket(obs.utc_hour),
    ))


def summarize_execution_segment(
    key: str,
    rows: Iterable[ExecutionObservation],
    *,
    minimum_sample: int = 40,
) -> VenueExecutionPerformance:
    sample = list(rows)
    if len(sample) < minimum_sample:
        return VenueExecutionPerformance(key,len(sample),None,None,None,None,"INSUFFICIENT")
    errors = [r.realized_cost_bps-r.predicted_cost_bps for r in sample]
    return VenueExecutionPerformance(
        segment_key=key,
        n=len(sample),
        mean_prediction_error_bps=round(mean(errors),3),
        mean_realized_cost_bps=round(mean(r.realized_cost_bps for r in sample),3),
        mean_fill_ratio=round(mean(r.fill_ratio for r in sample),4),
        mean_adverse_selection_bps=round(mean(r.adverse_selection_bps for r in sample),3),
        sample_status="OBSERVED",
    )


def learned_cost_adjustment_bps(perf: VenueExecutionPerformance) -> float:
    if perf.sample_status != "OBSERVED" or perf.mean_prediction_error_bps is None:
        return 0.0
    # Research/shadow correction only. Bound the correction so sparse or regime-specific
    # anomalies cannot create extreme production routing changes.
    return round(max(-10.0,min(15.0,perf.mean_prediction_error_bps)),3)
