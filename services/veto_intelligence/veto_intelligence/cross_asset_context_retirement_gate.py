from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal

from .cross_asset_conditional_admission import ConditionalResidualAdmissionDecision
from .cross_asset_context_retirement import ContextRetirementAssessment

Action = Literal["ALLOW", "REDUCE", "NO_TRADE"]


@dataclass(frozen=True)
class ContextRetirementAdmissionDecision:
    action: Action
    size_multiplier: Decimal
    retirement_state: str
    reason: str


def apply_context_retirement_gate(
    base: ConditionalResidualAdmissionDecision,
    retirement: ContextRetirementAssessment,
) -> ContextRetirementAdmissionDecision:
    """Apply tombstone lifecycle after all upstream conditional/residual gates.

    This gate can only reduce or revoke risk. A reborn lineage starts at <=10% SHADOW and
    must earn any later increase through the normal challenger/promotion machinery.
    """
    if base.action == "NO_TRADE":
        return ContextRetirementAdmissionDecision("NO_TRADE", Decimal("0"), retirement.state, base.reason)

    if retirement.state in {"RETIRED", "RESEARCH_ONLY"}:
        return ContextRetirementAdmissionDecision(
            "NO_TRADE", Decimal("0"), retirement.state,
            f"context is {retirement.state.lower()}; tombstone/research lifecycle blocks trading",
        )

    cap = max(Decimal("0"), min(Decimal("1"), retirement.size_multiplier))
    size = min(base.size_multiplier, cap)
    if size <= 0:
        return ContextRetirementAdmissionDecision(
            "NO_TRADE", Decimal("0"), retirement.state, "no allocation survives context retirement governance"
        )

    if retirement.state in {"RETIRE_CANDIDATE", "REBORN_SHADOW"}:
        return ContextRetirementAdmissionDecision(
            "REDUCE", size, retirement.state,
            f"context retirement state {retirement.state.lower()} permits bounded SHADOW observation only",
        )

    return ContextRetirementAdmissionDecision(
        "ALLOW" if base.action == "ALLOW" else "REDUCE",
        size,
        retirement.state,
        "context remains active; upstream conditional admission preserved",
    )
