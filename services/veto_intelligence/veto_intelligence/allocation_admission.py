from __future__ import annotations

from dataclasses import dataclass

from .capital_allocation import CapitalAllocation


@dataclass(slots=True, frozen=True)
class AllocationAdmissionResult:
    original_state: str
    final_state: str
    permitted_notional_usd: float
    size_reduction_required: bool
    reasons: tuple[str, ...]


def apply_allocation_to_admission(
    decision_state: str,
    proposed_notional_usd: float,
    allocation: CapitalAllocation,
) -> AllocationAdmissionResult:
    """Allocation can only preserve or make a decision more conservative."""
    original = decision_state.upper()
    final = original
    permitted = max(0.0, min(float(proposed_notional_usd), allocation.maximum_notional_usd))
    reduction = permitted + 1e-9 < max(0.0, float(proposed_notional_usd))

    if original == "ENTER":
        if allocation.state == "VETO" or permitted <= 0:
            final = "VETO"
        elif reduction or allocation.state == "REDUCE":
            final = "WAIT"

    reasons = allocation.reasons if final != original or reduction else ()
    return AllocationAdmissionResult(
        original_state=original,
        final_state=final,
        permitted_notional_usd=round(permitted, 2),
        size_reduction_required=reduction,
        reasons=tuple(reasons),
    )
