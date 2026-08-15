from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal

from .cross_asset_conditional_admission import ConditionalResidualAdmissionDecision
from .cross_asset_slice_reliability import SliceReliabilityAssessment

Action = Literal["ALLOW", "REDUCE", "NO_TRADE"]


@dataclass(frozen=True)
class SliceReliabilityAdmissionDecision:
    action: Action
    size_multiplier: Decimal
    reason: str


def apply_slice_reliability_gate(
    base: ConditionalResidualAdmissionDecision,
    reliability: SliceReliabilityAssessment,
) -> SliceReliabilityAdmissionDecision:
    """Never let stale historical slice quality override fresh deterioration."""
    if base.action == "NO_TRADE":
        return SliceReliabilityAdmissionDecision("NO_TRADE", Decimal("0"), base.reason)
    if reliability.state in {"DECAYED", "INSUFFICIENT"}:
        return SliceReliabilityAdmissionDecision(
            "NO_TRADE", Decimal("0"), f"conditional slice reliability is {reliability.state.lower()}; {reliability.reason}"
        )
    size = min(base.size_multiplier, reliability.size_multiplier)
    if reliability.state == "WATCH" or base.action == "REDUCE" or size < Decimal("0.50"):
        return SliceReliabilityAdmissionDecision(
            "REDUCE", size, f"conditional slice reliability is bounded; {reliability.reason}"
        )
    return SliceReliabilityAdmissionDecision("ALLOW", size, reliability.reason)
