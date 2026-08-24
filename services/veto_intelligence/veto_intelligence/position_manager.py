from __future__ import annotations

from dataclasses import dataclass
from enum import StrEnum

from .trading_bot import BotAction, TradeSide


POSITION_MANAGER_VERSION = "position-manager-v1"


class PositionDirective(StrEnum):
    HOLD = "HOLD"
    REDUCE = "REDUCE"
    EXIT = "EXIT"
    MOVE_STOP = "MOVE_STOP"


@dataclass(slots=True, frozen=True)
class ManagedPosition:
    side: TradeSide
    entry_price: float
    current_price: float
    stop_price: float
    take_profit_1: float
    take_profit_2: float
    quantity: float
    minutes_open: float
    realized_r_multiple: float = 0.0


@dataclass(slots=True, frozen=True)
class PositionContext:
    decision: BotAction
    thesis_invalidated: bool
    data_quality_score: float
    venue_health_score: float
    regime_alignment: float
    event_wait_required: bool
    trailing_atr: float
    maximum_holding_minutes: float = 480.0


@dataclass(slots=True, frozen=True)
class PositionInstruction:
    directive: PositionDirective
    target_quantity: float
    new_stop_price: float | None
    reason: str
    version: str = POSITION_MANAGER_VERSION


def _profit_r(position: ManagedPosition) -> float:
    initial_risk = abs(position.entry_price - position.stop_price)
    if initial_risk <= 0:
        return 0.0
    signed_move = (
        position.current_price - position.entry_price
        if position.side is TradeSide.LONG
        else position.entry_price - position.current_price
    )
    return signed_move / initial_risk


def manage_position(
    position: ManagedPosition,
    context: PositionContext,
) -> PositionInstruction:
    if position.quantity <= 0:
        raise ValueError("Position quantity must be positive")
    if min(position.entry_price, position.current_price, position.stop_price) <= 0:
        raise ValueError("Position prices must be positive")

    stop_hit = (
        position.current_price <= position.stop_price
        if position.side is TradeSide.LONG
        else position.current_price >= position.stop_price
    )
    if stop_hit:
        return PositionInstruction(PositionDirective.EXIT, 0.0, None, "STOP_HIT")

    if context.thesis_invalidated or context.decision in {BotAction.EXIT, BotAction.VETO}:
        return PositionInstruction(PositionDirective.EXIT, 0.0, None, "THESIS_OR_DECISION_INVALIDATED")

    if context.data_quality_score < 55 or context.venue_health_score < 55:
        return PositionInstruction(PositionDirective.EXIT, 0.0, None, "MARKET_EVIDENCE_UNTRUSTED")

    if context.event_wait_required and _profit_r(position) < 0.5:
        return PositionInstruction(PositionDirective.REDUCE, round(position.quantity * 0.5, 8), None, "EVENT_RISK_REDUCE")

    if context.regime_alignment < 0.25:
        return PositionInstruction(PositionDirective.REDUCE, round(position.quantity * 0.5, 8), None, "REGIME_DETERIORATION")

    if position.minutes_open >= context.maximum_holding_minutes and _profit_r(position) < 1.0:
        return PositionInstruction(PositionDirective.EXIT, 0.0, None, "TIME_STOP")

    profit_r = _profit_r(position)
    if profit_r >= 2.0 and context.trailing_atr > 0:
        trail_distance = context.trailing_atr * 1.2
        if position.side is TradeSide.LONG:
            candidate = max(position.stop_price, position.current_price - trail_distance)
        else:
            candidate = min(position.stop_price, position.current_price + trail_distance)
        if candidate != position.stop_price:
            return PositionInstruction(
                PositionDirective.MOVE_STOP,
                position.quantity,
                round(candidate, 8),
                "TRAIL_AFTER_2R",
            )

    if profit_r >= 1.0:
        breakeven = position.entry_price
        improve = (
            breakeven > position.stop_price
            if position.side is TradeSide.LONG
            else breakeven < position.stop_price
        )
        if improve:
            return PositionInstruction(
                PositionDirective.MOVE_STOP,
                position.quantity,
                round(breakeven, 8),
                "PROTECT_AT_BREAKEVEN_AFTER_1R",
            )

    return PositionInstruction(PositionDirective.HOLD, position.quantity, None, "NO_ACTION")
