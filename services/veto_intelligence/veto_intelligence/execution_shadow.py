from __future__ import annotations

from dataclasses import dataclass
from typing import Mapping

from .execution_learning import VenueExecutionPerformance, learned_cost_adjustment_bps


EXECUTION_SHADOW_VERSION = "execution-shadow-v1"


@dataclass(slots=True, frozen=True)
class VenueCostCandidate:
    venue: str
    baseline_cost_bps: float
    learned_cost_bps: float
    confidence: float


@dataclass(slots=True, frozen=True)
class ExecutionShadowReview:
    state: str
    baseline_realized_cost_bps: float
    challenger_realized_cost_bps: float
    improvement_bps: float
    baseline_fill_ratio: float
    challenger_fill_ratio: float
    baseline_adverse_selection_bps: float
    challenger_adverse_selection_bps: float
    n: int
    version: str = EXECUTION_SHADOW_VERSION


def apply_learned_costs(
    baseline_costs_bps: Mapping[str,float],
    performance: Mapping[str,VenueExecutionPerformance],
    segment_keys_by_venue: Mapping[str,str],
) -> tuple[VenueCostCandidate,...]:
    out=[]
    for venue,cost in baseline_costs_bps.items():
        key=segment_keys_by_venue.get(venue)
        perf=performance.get(key) if key else None
        adj=learned_cost_adjustment_bps(perf) if perf else 0.0
        confidence=0.0 if perf is None or perf.sample_status!="OBSERVED" else min(1.0,perf.n/200.0)
        out.append(VenueCostCandidate(venue,float(cost),max(0.0,float(cost)+adj),round(confidence,3)))
    return tuple(out)


def review_execution_challenger(
    *,
    n:int,
    baseline_realized_cost_bps:float,
    challenger_realized_cost_bps:float,
    baseline_fill_ratio:float,
    challenger_fill_ratio:float,
    baseline_adverse_selection_bps:float,
    challenger_adverse_selection_bps:float,
    minimum_sample:int=100,
    minimum_cost_improvement_bps:float=0.75,
    maximum_fill_ratio_degradation:float=0.01,
    maximum_adverse_selection_degradation_bps:float=0.5,
)->ExecutionShadowReview:
    improvement=baseline_realized_cost_bps-challenger_realized_cost_bps
    state="INSUFFICIENT"
    if n>=minimum_sample:
        state="HOLD_SHADOW"
        if (
            improvement>=minimum_cost_improvement_bps
            and challenger_fill_ratio>=baseline_fill_ratio-maximum_fill_ratio_degradation
            and challenger_adverse_selection_bps<=baseline_adverse_selection_bps+maximum_adverse_selection_degradation_bps
        ):
            state="PROMOTION_REVIEW"
    return ExecutionShadowReview(
        state,round(baseline_realized_cost_bps,3),round(challenger_realized_cost_bps,3),round(improvement,3),
        round(baseline_fill_ratio,4),round(challenger_fill_ratio,4),
        round(baseline_adverse_selection_bps,3),round(challenger_adverse_selection_bps,3),n,
    )
