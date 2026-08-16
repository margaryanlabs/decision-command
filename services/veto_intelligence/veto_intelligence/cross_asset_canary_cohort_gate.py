from __future__ import annotations

from dataclasses import dataclass
from enum import Enum

from .cross_asset_canary_cohort_comparison import CohortComparison, CohortVerdict


class CohortGateAction(str, Enum):
    HOLD = "HOLD"
    ADVANCE_OK = "ADVANCE_OK"
    ROLLBACK = "ROLLBACK"
    BLOCK = "BLOCK"


@dataclass(frozen=True)
class CohortGateDecision:
    action: CohortGateAction
    size_multiplier: float
    reason: str


def gate_canary_with_control(
    comparison: CohortComparison,
    *,
    upstream_size_multiplier: float,
) -> CohortGateDecision:
    cap = max(0.0, min(1.0, upstream_size_multiplier))

    if comparison.verdict == CohortVerdict.CONTAMINATED:
        return CohortGateDecision(CohortGateAction.BLOCK, 0.0, "cohort provenance contaminated")
    if comparison.verdict == CohortVerdict.DEGRADED:
        return CohortGateDecision(CohortGateAction.ROLLBACK, 0.0, comparison.reason)
    if comparison.verdict == CohortVerdict.INSUFFICIENT:
        return CohortGateDecision(CohortGateAction.HOLD, min(cap, 0.01), comparison.reason)
    if comparison.verdict == CohortVerdict.NEUTRAL:
        return CohortGateDecision(CohortGateAction.HOLD, min(cap, 0.01), comparison.reason)
    return CohortGateDecision(CohortGateAction.ADVANCE_OK, cap, comparison.reason)
