from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal

Side = Literal["BUY", "SELL"]
Exchange = Literal["binance", "bybit", "okx"]


@dataclass(frozen=True)
class ProtectivePlan:
    entry_side: Side
    quantity: Decimal
    entry_price: Decimal
    stop_price: Decimal
    take_profit_price: Decimal
    liquidation_price: Decimal | None
    initial_risk_per_unit: Decimal
    reward_per_unit: Decimal
    risk_reward: Decimal
    liquidation_buffer_pct: Decimal | None


@dataclass(frozen=True)
class VenueProtectionPlan:
    exchange: Exchange
    entry_side: Side
    exit_side: Side
    quantity: Decimal
    stop_price: Decimal
    take_profit_price: Decimal
    native_entry_protection: bool
    failure_policy: Literal["FLATTEN", "HALT"] = "FLATTEN"


@dataclass(frozen=True)
class ProtectionState:
    entry_filled: bool
    stop_live: bool
    target_live: bool
    position_qty: Decimal

    @property
    def protected(self) -> bool:
        return self.position_qty == 0 or (self.stop_live and self.target_live)

    @property
    def emergency_flatten_required(self) -> bool:
        return self.position_qty != 0 and not self.stop_live


def build_protective_plan(
    *,
    entry_side: Side,
    quantity: Decimal,
    entry_price: Decimal,
    stop_price: Decimal,
    take_profit_price: Decimal,
    liquidation_price: Decimal | None = None,
    min_rr: Decimal = Decimal("1.5"),
    min_liquidation_buffer_pct: Decimal = Decimal("0.75"),
) -> ProtectivePlan:
    if quantity <= 0 or entry_price <= 0:
        raise ValueError("quantity and entry price must be positive")
    if entry_side == "BUY":
        if not (stop_price < entry_price < take_profit_price):
            raise ValueError("long geometry requires stop < entry < take profit")
        risk = entry_price - stop_price
        reward = take_profit_price - entry_price
        liq_buffer = ((entry_price - liquidation_price) / entry_price * Decimal("100")) if liquidation_price else None
    else:
        if not (take_profit_price < entry_price < stop_price):
            raise ValueError("short geometry requires take profit < entry < stop")
        risk = stop_price - entry_price
        reward = entry_price - take_profit_price
        liq_buffer = ((liquidation_price - entry_price) / entry_price * Decimal("100")) if liquidation_price else None
    rr = reward / risk
    if rr < min_rr:
        raise PermissionError(f"risk/reward {rr:.3f} below minimum {min_rr}")
    if liq_buffer is not None and liq_buffer < min_liquidation_buffer_pct:
        raise PermissionError(f"liquidation buffer {liq_buffer:.3f}% below minimum {min_liquidation_buffer_pct}%")
    return ProtectivePlan(entry_side, quantity, entry_price, stop_price, take_profit_price, liquidation_price, risk, reward, rr, liq_buffer)


def build_venue_protection_plan(*, exchange: Exchange, entry_side: Side, quantity: Decimal, stop_price: Decimal, take_profit_price: Decimal) -> VenueProtectionPlan:
    if quantity <= 0:
        raise ValueError("quantity must be positive")
    return VenueProtectionPlan(
        exchange=exchange,
        entry_side=entry_side,
        exit_side="SELL" if entry_side == "BUY" else "BUY",
        quantity=quantity,
        stop_price=stop_price,
        take_profit_price=take_profit_price,
        native_entry_protection=(exchange == "bybit"),
    )


def assert_protection_after_fill(state: ProtectionState) -> None:
    if state.emergency_flatten_required:
        raise PermissionError("Filled position is not protected by an active stop; emergency flatten required.")


def emergency_liquidation_distance_pct(*, side: Side, mark_price: Decimal, liquidation_price: Decimal) -> Decimal:
    if mark_price <= 0:
        return Decimal("0")
    distance = (mark_price - liquidation_price) if side == "BUY" else (liquidation_price - mark_price)
    return max(Decimal("0"), (distance / mark_price) * Decimal("100"))


def requires_emergency_exit(*, side: Side, mark_price: Decimal, liquidation_price: Decimal | None, threshold_pct: Decimal = Decimal("0.55")) -> bool:
    if liquidation_price is None:
        return False
    return emergency_liquidation_distance_pct(side=side, mark_price=mark_price, liquidation_price=liquidation_price) <= threshold_pct
