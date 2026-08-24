from __future__ import annotations

from dataclasses import dataclass, field
from enum import StrEnum
from hashlib import sha256

from .trading_bot import TradePlan, TradeSide


PAPER_BROKER_VERSION = "paper-broker-v1"


class PaperOrderState(StrEnum):
    NEW = "NEW"
    FILLED = "FILLED"
    REJECTED = "REJECTED"
    CANCELLED = "CANCELLED"


@dataclass(slots=True, frozen=True)
class PaperFill:
    order_id: str
    price: float
    quantity: float
    notional_usd: float
    fee_usd: float
    slippage_bps: float


@dataclass(slots=True)
class PaperOrder:
    order_id: str
    client_order_id: str
    side: TradeSide
    requested_notional_usd: float
    state: PaperOrderState
    fill: PaperFill | None = None
    reject_reason: str | None = None


@dataclass(slots=True)
class PaperBroker:
    fee_bps: float = 4.0
    default_slippage_bps: float = 2.0
    orders: dict[str, PaperOrder] = field(default_factory=dict)
    client_index: dict[str, str] = field(default_factory=dict)

    def _id(self, client_order_id: str) -> str:
        return "paper_" + sha256(client_order_id.encode("utf-8")).hexdigest()[:16]

    def submit_market(
        self,
        plan: TradePlan,
        *,
        client_order_id: str,
        market_price: float,
        available_notional_usd: float,
        slippage_bps: float | None = None,
    ) -> PaperOrder:
        if client_order_id in self.client_index:
            return self.orders[self.client_index[client_order_id]]

        order_id = self._id(client_order_id)
        if plan.notional_usd <= 0 or plan.entry_price is None:
            order = PaperOrder(
                order_id,
                client_order_id,
                plan.side,
                plan.notional_usd,
                PaperOrderState.REJECTED,
                reject_reason="TRADE_PLAN_NOT_EXECUTABLE",
            )
            self.orders[order_id] = order
            self.client_index[client_order_id] = order_id
            return order

        if market_price <= 0 or available_notional_usd <= 0:
            order = PaperOrder(
                order_id,
                client_order_id,
                plan.side,
                plan.notional_usd,
                PaperOrderState.REJECTED,
                reject_reason="NO_MARKET_LIQUIDITY",
            )
            self.orders[order_id] = order
            self.client_index[client_order_id] = order_id
            return order

        fill_notional = min(plan.notional_usd, available_notional_usd)
        effective_slippage = self.default_slippage_bps if slippage_bps is None else max(0.0, slippage_bps)
        sign = 1.0 if plan.side is TradeSide.LONG else -1.0
        fill_price = market_price * (1.0 + sign * effective_slippage / 10_000)
        quantity = fill_notional / fill_price
        fee = fill_notional * self.fee_bps / 10_000

        fill = PaperFill(
            order_id=order_id,
            price=round(fill_price, 8),
            quantity=round(quantity, 12),
            notional_usd=round(fill_notional, 2),
            fee_usd=round(fee, 4),
            slippage_bps=round(effective_slippage, 4),
        )
        order = PaperOrder(
            order_id,
            client_order_id,
            plan.side,
            plan.notional_usd,
            PaperOrderState.FILLED,
            fill=fill,
        )
        self.orders[order_id] = order
        self.client_index[client_order_id] = order_id
        return order
