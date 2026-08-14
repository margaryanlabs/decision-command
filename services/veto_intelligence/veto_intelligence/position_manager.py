from __future__ import annotations

from dataclasses import dataclass, replace
from decimal import Decimal
from typing import Literal

PositionAction = Literal["HOLD", "MOVE_STOP", "PARTIAL_EXIT", "EXIT", "EMERGENCY_EXIT"]


@dataclass(frozen=True)
class PositionPolicy:
    break_even_at_r: Decimal = Decimal("1.0")
    partial_exit_at_r: Decimal = Decimal("1.5")
    partial_exit_fraction: Decimal = Decimal("0.35")
    trail_start_at_r: Decimal = Decimal("2.0")
    trail_distance_r: Decimal = Decimal("0.75")
    max_holding_seconds: int = 21_600
    stale_thesis_seconds: int = 900


@dataclass(frozen=True)
class ManagedPosition:
    symbol: str
    side: Literal["LONG", "SHORT"]
    entry: Decimal
    stop: Decimal
    target: Decimal
    initial_qty: Decimal
    remaining_qty: Decimal
    opened_at_ms: int
    highest_price: Decimal
    lowest_price: Decimal
    break_even_armed: bool = False
    partial_taken: bool = False
    thesis_broken: bool = False

    @property
    def initial_risk_per_unit(self) -> Decimal:
        return abs(self.entry - self.stop)


@dataclass(frozen=True)
class PositionDecision:
    action: PositionAction
    position: ManagedPosition
    exit_qty: Decimal = Decimal("0")
    new_stop: Decimal | None = None
    reason: str = ""


def mark_to_r(position: ManagedPosition, price: Decimal) -> Decimal:
    risk = position.initial_risk_per_unit
    if risk <= 0:
        return Decimal("0")
    pnl = price - position.entry if position.side == "LONG" else position.entry - price
    return pnl / risk


def manage_position(
    position: ManagedPosition,
    *,
    price: Decimal,
    now_ms: int,
    policy: PositionPolicy,
    venue_healthy: bool,
    market_data_fresh: bool,
    liquidation_distance_pct: Decimal | None = None,
) -> PositionDecision:
    updated = replace(
        position,
        highest_price=max(position.highest_price, price),
        lowest_price=min(position.lowest_price, price),
    )
    age_seconds = max(0, (now_ms - position.opened_at_ms) // 1000)
    r = mark_to_r(updated, price)

    if not venue_healthy:
        return PositionDecision("EMERGENCY_EXIT", updated, updated.remaining_qty, reason="execution venue unhealthy")
    if liquidation_distance_pct is not None and liquidation_distance_pct <= Decimal("1.0"):
        return PositionDecision("EMERGENCY_EXIT", updated, updated.remaining_qty, reason="liquidation distance below 1%")
    if updated.thesis_broken:
        return PositionDecision("EXIT", updated, updated.remaining_qty, reason="trade thesis invalidated")
    if age_seconds >= policy.max_holding_seconds:
        return PositionDecision("EXIT", updated, updated.remaining_qty, reason="maximum holding time reached")
    if not market_data_fresh and age_seconds >= policy.stale_thesis_seconds:
        return PositionDecision("EXIT", updated, updated.remaining_qty, reason="market evidence stale beyond position policy")

    stop_hit = price <= updated.stop if updated.side == "LONG" else price >= updated.stop
    target_hit = price >= updated.target if updated.side == "LONG" else price <= updated.target
    if stop_hit:
        return PositionDecision("EXIT", updated, updated.remaining_qty, reason="protective stop reached")
    if target_hit:
        return PositionDecision("EXIT", updated, updated.remaining_qty, reason="target reached")

    if not updated.break_even_armed and r >= policy.break_even_at_r:
        updated = replace(updated, break_even_armed=True, stop=updated.entry)
        return PositionDecision("MOVE_STOP", updated, new_stop=updated.entry, reason=f"{r:.2f}R reached; protect principal")

    if not updated.partial_taken and r >= policy.partial_exit_at_r:
        qty = min(updated.remaining_qty, updated.initial_qty * policy.partial_exit_fraction)
        updated = replace(updated, partial_taken=True, remaining_qty=updated.remaining_qty - qty)
        return PositionDecision("PARTIAL_EXIT", updated, exit_qty=qty, reason=f"{r:.2f}R reached; realize partial edge")

    if r >= policy.trail_start_at_r:
        risk = updated.initial_risk_per_unit
        if updated.side == "LONG":
            candidate = updated.highest_price - policy.trail_distance_r * risk
            if candidate > updated.stop:
                updated = replace(updated, stop=candidate)
                return PositionDecision("MOVE_STOP", updated, new_stop=candidate, reason="R-multiple trailing stop advanced")
        else:
            candidate = updated.lowest_price + policy.trail_distance_r * risk
            if candidate < updated.stop:
                updated = replace(updated, stop=candidate)
                return PositionDecision("MOVE_STOP", updated, new_stop=candidate, reason="R-multiple trailing stop advanced")

    return PositionDecision("HOLD", updated, reason=f"position inside policy · {r:.2f}R")
