from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal, Sequence

Action = Literal["CANCEL", "KEEP", "REDUCE_ONLY", "HOLD", "BLOCK"]

@dataclass(frozen=True)
class VenueOrderState:
    reservation_id: str
    venue: str
    remaining_notional: Decimal
    state: str
    provenance_hash: str

@dataclass(frozen=True)
class VenueExposure:
    venue: str
    notional: Decimal
    liquidity_score: Decimal
    expected_exit_impact_bps: Decimal
    health_score: Decimal
    provenance_hash: str

@dataclass(frozen=True)
class CompensatingInstruction:
    venue: str
    action: Action
    notional: Decimal
    reservation_id: str | None
    priority: Decimal
    reason: str

@dataclass(frozen=True)
class CompensatingPlan:
    action: Action
    target_notional: Decimal
    actual_notional: Decimal
    overfill_notional: Decimal
    planned_reduce_notional: Decimal
    instructions: tuple[CompensatingInstruction, ...]
    reason: str


def build_compensating_plan(*, target_notional: Decimal, orders: Sequence[VenueOrderState], exposures: Sequence[VenueExposure], provenance_valid: bool = True) -> CompensatingPlan:
    if target_notional < 0:
        raise ValueError("target_notional must be non-negative")
    if not provenance_valid:
        return _blocked(target_notional, "compensation provenance invalid")
    order_ids = [o.reservation_id for o in orders]
    prov = [o.provenance_hash for o in orders] + [e.provenance_hash for e in exposures]
    if len(order_ids) != len(set(order_ids)) or len(prov) != len(set(prov)) or any(not p for p in prov):
        return _blocked(target_notional, "duplicate order/provenance in saga recovery")

    actual = sum((max(Decimal("0"), e.notional) for e in exposures), Decimal("0"))
    overfill = max(Decimal("0"), actual - target_notional)
    instructions: list[CompensatingInstruction] = []

    # Cancel all open risk-increasing reservations first; never cancel reduce-only/protective states here.
    for o in orders:
        if o.remaining_notional < 0:
            return _blocked(target_notional, "negative reservation remaining notional")
        state = o.state.upper()
        if state in {"OPEN", "UNKNOWN"} and o.remaining_notional > 0:
            instructions.append(CompensatingInstruction(o.venue, "CANCEL", o.remaining_notional, o.reservation_id, Decimal("100"), "remove unresolved/new-risk reservation before compensation"))
        elif state in {"FILLED", "RELEASED", "CANCELLED"}:
            instructions.append(CompensatingInstruction(o.venue, "KEEP", Decimal("0"), o.reservation_id, Decimal("0"), "terminal reservation requires no new-risk action"))

    if overfill == 0:
        return CompensatingPlan("KEEP", target_notional, actual, Decimal("0"), Decimal("0"), tuple(instructions), "cancel stale/new-risk reservations; no exposure overfill remains")

    eligible = [e for e in exposures if e.notional > 0 and e.health_score >= Decimal("0.60") and e.liquidity_score > 0]
    if not eligible:
        return CompensatingPlan("HOLD", target_notional, actual, overfill, Decimal("0"), tuple(instructions), "overfill exists but no healthy venue can execute reduce-only compensation")

    def score(e: VenueExposure) -> Decimal:
        return e.liquidity_score * Decimal("0.55") + e.health_score * Decimal("0.30") - (e.expected_exit_impact_bps / Decimal("100")) * Decimal("0.15")

    remaining = overfill
    reduced = Decimal("0")
    for e in sorted(eligible, key=score, reverse=True):
        if remaining <= 0:
            break
        amt = min(e.notional, remaining)
        if amt <= 0:
            continue
        instructions.append(CompensatingInstruction(e.venue, "REDUCE_ONLY", amt, None, score(e), "reduce saga overfill on healthiest/liquid venue without increasing directional risk"))
        remaining -= amt
        reduced += amt

    if remaining > 0:
        return CompensatingPlan("HOLD", target_notional, actual, overfill, reduced, tuple(instructions), "partial compensation planned but healthy capacity is insufficient")
    return CompensatingPlan("REDUCE_ONLY", target_notional, actual, overfill, reduced, tuple(instructions), "minimum reduce-only compensation returns exposure to target")


def _blocked(target: Decimal, reason: str) -> CompensatingPlan:
    return CompensatingPlan("BLOCK", target, Decimal("0"), Decimal("0"), Decimal("0"), (), reason)
