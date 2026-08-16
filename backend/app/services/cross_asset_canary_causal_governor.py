from __future__ import annotations

from dataclasses import dataclass
from enum import Enum

from app.services.cross_asset_canary_causal_attribution import CausalAttributionResult, CausalAttributionState
from app.services.cross_asset_canary_parallel_trends import ParallelTrendsResult, ParallelTrendsState


class CausalGovernorAction(str, Enum):
    ADVANCE_OK = "ADVANCE_OK"
    HOLD = "HOLD"
    ROLLBACK = "ROLLBACK"
    BLOCK = "BLOCK"


@dataclass(frozen=True)
class CausalGovernorDecision:
    action: CausalGovernorAction
    size_cap: float
    reason: str


def govern_causal_canary(
    attribution: CausalAttributionResult,
    parallel_trends: ParallelTrendsResult,
    *,
    upstream_size_cap: float,
) -> CausalGovernorDecision:
    cap = max(0.0, upstream_size_cap)
    if parallel_trends.state in {ParallelTrendsState.FAIL, ParallelTrendsState.CONTAMINATED}:
        return CausalGovernorDecision(CausalGovernorAction.ROLLBACK, 0.0, parallel_trends.reason)
    if parallel_trends.state == ParallelTrendsState.INSUFFICIENT:
        return CausalGovernorDecision(CausalGovernorAction.BLOCK, 0.0, parallel_trends.reason)
    if parallel_trends.state == ParallelTrendsState.WATCH:
        return CausalGovernorDecision(CausalGovernorAction.HOLD, min(cap, 0.01), parallel_trends.reason)

    if attribution.state == CausalAttributionState.IMPROVED:
        return CausalGovernorDecision(CausalGovernorAction.ADVANCE_OK, cap, "parallel-trends-qualified causal improvement")
    if attribution.state == CausalAttributionState.NEUTRAL:
        return CausalGovernorDecision(CausalGovernorAction.HOLD, cap, "no material causal effect")
    if attribution.state == CausalAttributionState.INSUFFICIENT:
        return CausalGovernorDecision(CausalGovernorAction.BLOCK, 0.0, attribution.reason)
    if attribution.state in {CausalAttributionState.DEGRADED, CausalAttributionState.CONTAMINATED}:
        return CausalGovernorDecision(CausalGovernorAction.ROLLBACK, 0.0, attribution.reason)
    return CausalGovernorDecision(CausalGovernorAction.BLOCK, 0.0, "unknown causal governance state")
