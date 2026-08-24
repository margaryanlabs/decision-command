from __future__ import annotations

from dataclasses import dataclass

from .exchange_adapter import ExchangeOrderRequest, ExchangeOrderType
from .trading_bot import TradePlan, TradeSide


PROTECTIVE_ORDERS_VERSION = "protective-orders-v1"


@dataclass(slots=True, frozen=True)
class ProtectiveOrderSet:
    stop: ExchangeOrderRequest
    targets: tuple[ExchangeOrderRequest, ...]
    total_target_quantity: float
    version: str = PROTECTIVE_ORDERS_VERSION


def _closing_side(side: TradeSide) -> TradeSide:
    return TradeSide.SHORT if side is TradeSide.LONG else TradeSide.LONG


def build_protective_orders(
    *,
    symbol: str,
    plan: TradePlan,
    filled_quantity: float,
    decision_id: str,
    target_weights: tuple[float, float, float] = (0.4, 0.35, 0.25),
) -> ProtectiveOrderSet:
    if filled_quantity <= 0:
        raise ValueError("filled_quantity must be positive")
    if len(target_weights) != 3 or any(weight <= 0 for weight in target_weights):
        raise ValueError("target_weights must contain three positive values")
    total_weight = sum(target_weights)
    weights = tuple(weight / total_weight for weight in target_weights)
    close_side = _closing_side(plan.side)

    stop = ExchangeOrderRequest(
        symbol=symbol,
        side=close_side,
        order_type=ExchangeOrderType.STOP_MARKET,
        quantity=filled_quantity,
        client_order_id=f"{decision_id}-stop-v1",
        reduce_only=True,
        trigger_price=plan.stop_price,
    )
    target_prices = (plan.take_profit_1, plan.take_profit_2, plan.take_profit_3)
    targets: list[ExchangeOrderRequest] = []
    allocated = 0.0
    for index, (weight, price) in enumerate(zip(weights, target_prices, strict=True), start=1):
        quantity = filled_quantity * weight
        if index == 3:
            quantity = filled_quantity - allocated
        allocated += quantity
        targets.append(
            ExchangeOrderRequest(
                symbol=symbol,
                side=close_side,
                order_type=ExchangeOrderType.TAKE_PROFIT_MARKET,
                quantity=quantity,
                client_order_id=f"{decision_id}-tp{index}-v1",
                reduce_only=True,
                trigger_price=price,
            )
        )
    return ProtectiveOrderSet(stop, tuple(targets), allocated)


def validate_protective_coverage(
    protective: ProtectiveOrderSet,
    *,
    open_quantity: float,
    tolerance: float = 1e-9,
) -> tuple[bool, tuple[str, ...]]:
    reasons: list[str] = []
    if abs(protective.stop.quantity - open_quantity) > tolerance:
        reasons.append("STOP_DOES_NOT_COVER_POSITION")
    if abs(protective.total_target_quantity - open_quantity) > tolerance:
        reasons.append("TARGETS_DO_NOT_COVER_POSITION")
    if not protective.stop.reduce_only or any(not row.reduce_only for row in protective.targets):
        reasons.append("PROTECTIVE_ORDER_NOT_REDUCE_ONLY")
    return not reasons, tuple(reasons)
