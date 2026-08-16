from __future__ import annotations

from dataclasses import dataclass
from enum import Enum

from app.services.cross_asset_canary_causal_attribution import CausalAttributionResult, CausalAttributionState


class CausalCanaryAction(str, Enum):
    ADVANCE_OK = "ADVANCE_OK"
    HOLD = "HOLD"
    ROLLBACK = "ROLLBACK"
    BLOCK = "BLOCK"


@dataclass(frozen=True)
class CausalCanaryDecision:
    action: CausalCanaryAction
    size_cap: float
    reason: str


def decide_causal_canary_rollout(
    result: CausalAttributionResult,
    *,
    upstream_size_cap: float,
) -> CausalCanaryDecision:
    cap = max(0.0, upstream_size_cap)
    if result.state == CausalAttributionState.IMPROVED:
        return CausalCanaryDecision(CausalCanaryAction.ADVANCE_OK, cap, "causal improvement supports next canary-stage evaluation")
    if result.state == CausalAttributionState.NEUTRAL:
        return CausalCanaryDecision(CausalCanaryAction.HOLD, cap, "no material causal improvement; hold current stage")
    if result.state == CausalAttributionState.INSUFFICIENT:
        return CausalCanaryDecision(CausalCanaryAction.HOLD, 0.0, "insufficient pre/post paired evidence")
    if result.state in {CausalAttributionState.DEGRADED, CausalAttributionState.CONTAMINATED}:
        return CausalCanaryDecision(CausalCanaryAction.ROLLBACK, 0.0, result.reason)
    return CausalCanaryDecision(CausalCanaryAction.BLOCK, 0.0, "unknown causal attribution state")
