from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal

from .cross_asset_conditional_admission import ConditionalResidualAdmissionDecision
from .cross_asset_slice_recovery import SliceRecoveryAssessment

Action = Literal["ALLOW", "REDUCE", "NO_TRADE"]


@dataclass(frozen=True)
class SliceRecoveryAdmissionDecision:
    action: Action
    size_multiplier: Decimal
    reason: str


def apply_slice_recovery_gate(
    base: ConditionalResidualAdmissionDecision,
    recovery: SliceRecoveryAssessment,
) -> SliceRecoveryAdmissionDecision:
    """Apply recovery as a one-way risk ceiling; it can never add risk above upstream gates."""
    if base.action == "NO_TRADE":
        return SliceRecoveryAdmissionDecision("NO_TRADE", Decimal("0"), base.reason)

    if recovery.state in {"INSUFFICIENT", "QUARANTINED"}:
        return SliceRecoveryAdmissionDecision(
            "NO_TRADE", Decimal("0"), f"conditional slice recovery is {recovery.state.lower()}; {recovery.reason}"
        )

    size = min(base.size_multiplier, recovery.size_multiplier)
    if size <= 0:
        return SliceRecoveryAdmissionDecision("NO_TRADE", Decimal("0"), "no risk budget survives recovery gate")

    if recovery.state != "RESTORED" or base.action == "REDUCE" or size < Decimal("0.50"):
        return SliceRecoveryAdmissionDecision(
            "REDUCE", size, f"slice recovery is {recovery.state.lower()}; allocation remains staged"
        )

    return SliceRecoveryAdmissionDecision(
        "ALLOW", size, "slice recovery fully restored and upstream conditional allowance remains valid"
    )
