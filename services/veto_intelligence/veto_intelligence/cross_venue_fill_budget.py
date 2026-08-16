from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal, Sequence

ReservationState = Literal["OPEN", "FILLED", "RELEASED", "UNKNOWN"]
BudgetAction = Literal["ALLOW", "HOLD", "BLOCK"]

@dataclass(frozen=True)
class FillReservation:
    reservation_id: str
    venue: str
    reserved_notional: Decimal
    filled_notional: Decimal
    state: ReservationState
    provenance_hash: str

@dataclass(frozen=True)
class FillBudgetDecision:
    action: BudgetAction
    target_notional: Decimal
    executed_notional: Decimal
    reserved_notional: Decimal
    available_notional: Decimal
    requested_slice_notional: Decimal
    allowed_slice_notional: Decimal
    reason: str


def assess_cross_venue_fill_budget(
    *,
    target_notional: Decimal,
    executed_notional: Decimal,
    requested_slice_notional: Decimal,
    reservations: Sequence[FillReservation],
    reconciliation_clean: bool,
    provenance_valid: bool = True,
    tolerance_notional: Decimal = Decimal("0"),
) -> FillBudgetDecision:
    if target_notional < 0 or executed_notional < 0 or requested_slice_notional < 0 or tolerance_notional < 0:
        raise ValueError("notional inputs must be non-negative")
    if not provenance_valid:
        return _decision("BLOCK", target_notional, executed_notional, Decimal("0"), requested_slice_notional, Decimal("0"), "fill-budget provenance is invalid")

    ids = [r.reservation_id for r in reservations]
    prov = [r.provenance_hash for r in reservations]
    if len(ids) != len(set(ids)) or len(prov) != len(set(prov)) or any(not p for p in prov):
        return _decision("BLOCK", target_notional, executed_notional, Decimal("0"), requested_slice_notional, Decimal("0"), "duplicate reservation/provenance detected")
    if any(r.reserved_notional < 0 or r.filled_notional < 0 or r.filled_notional > r.reserved_notional for r in reservations):
        return _decision("BLOCK", target_notional, executed_notional, Decimal("0"), requested_slice_notional, Decimal("0"), "invalid reservation accounting")

    if not reconciliation_clean or any(r.state == "UNKNOWN" for r in reservations):
        active = sum((max(Decimal("0"), r.reserved_notional - r.filled_notional) for r in reservations if r.state == "OPEN"), Decimal("0"))
        return _decision("HOLD", target_notional, executed_notional, active, requested_slice_notional, Decimal("0"), "reconciliation is not clean or reservation state is unknown")

    active_reserved = sum((max(Decimal("0"), r.reserved_notional - r.filled_notional) for r in reservations if r.state == "OPEN"), Decimal("0"))
    budget_used = executed_notional + active_reserved
    hard_limit = target_notional + tolerance_notional
    if budget_used > hard_limit:
        return _decision("BLOCK", target_notional, executed_notional, active_reserved, requested_slice_notional, Decimal("0"), "executed plus reserved exposure already exceeds the global target")

    available = max(Decimal("0"), hard_limit - budget_used)
    if requested_slice_notional == 0:
        return _decision("ALLOW", target_notional, executed_notional, active_reserved, requested_slice_notional, Decimal("0"), "no additional slice requested")
    if available <= 0:
        return _decision("HOLD", target_notional, executed_notional, active_reserved, requested_slice_notional, Decimal("0"), "global execution budget is fully reserved or executed")

    allowed = min(requested_slice_notional, available)
    return _decision("ALLOW", target_notional, executed_notional, active_reserved, requested_slice_notional, allowed, "slice fits inside atomic cross-venue execution budget")


def _decision(action: BudgetAction, target: Decimal, executed: Decimal, reserved: Decimal, requested: Decimal, allowed: Decimal, reason: str) -> FillBudgetDecision:
    available = max(Decimal("0"), target - executed - reserved)
    return FillBudgetDecision(action, target, executed, reserved, available, requested, allowed, reason)
