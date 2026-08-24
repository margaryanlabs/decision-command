from __future__ import annotations

from dataclasses import dataclass
from enum import StrEnum
from typing import Protocol

from .trading_bot import TradeSide


EXCHANGE_ADAPTER_VERSION = "exchange-adapter-v1"


class ExecutionMode(StrEnum):
    PAPER = "PAPER"
    ASSISTED = "ASSISTED"
    LIVE_CANARY = "LIVE_CANARY"
    AUTONOMOUS = "AUTONOMOUS"


class ExchangeOrderType(StrEnum):
    MARKET = "MARKET"
    LIMIT = "LIMIT"
    STOP_MARKET = "STOP_MARKET"
    TAKE_PROFIT_MARKET = "TAKE_PROFIT_MARKET"


@dataclass(slots=True, frozen=True)
class ExchangeOrderRequest:
    symbol: str
    side: TradeSide
    order_type: ExchangeOrderType
    quantity: float
    client_order_id: str
    reduce_only: bool = False
    price: float | None = None
    trigger_price: float | None = None


@dataclass(slots=True, frozen=True)
class ExchangeOrderSnapshot:
    venue: str
    exchange_order_id: str
    client_order_id: str
    symbol: str
    side: TradeSide
    state: str
    quantity: float
    filled_quantity: float
    average_fill_price: float | None
    reduce_only: bool
    sequence: int | None = None


@dataclass(slots=True, frozen=True)
class ExchangePositionSnapshot:
    venue: str
    symbol: str
    signed_quantity: float
    average_entry_price: float | None
    unrealized_pnl_usd: float | None


class ExchangeExecutionAdapter(Protocol):
    venue: str

    def submit_order(self, request: ExchangeOrderRequest) -> ExchangeOrderSnapshot: ...

    def cancel_order(self, *, symbol: str, client_order_id: str) -> ExchangeOrderSnapshot: ...

    def fetch_open_orders(self, *, symbol: str | None = None) -> tuple[ExchangeOrderSnapshot, ...]: ...

    def fetch_order(self, *, symbol: str, client_order_id: str) -> ExchangeOrderSnapshot | None: ...

    def fetch_positions(self) -> tuple[ExchangePositionSnapshot, ...]: ...


@dataclass(slots=True, frozen=True)
class ExecutionPermission:
    mode: ExecutionMode
    approved: bool
    approval_id: str | None = None
    maximum_notional_usd: float | None = None


def require_execution_permission(
    permission: ExecutionPermission,
    *,
    requested_notional_usd: float,
) -> None:
    if permission.mode is ExecutionMode.PAPER:
        return
    if not permission.approved:
        raise PermissionError("Execution requires explicit approval outside PAPER mode")
    if permission.mode is ExecutionMode.ASSISTED and not permission.approval_id:
        raise PermissionError("ASSISTED execution requires a durable approval_id")
    if (
        permission.maximum_notional_usd is not None
        and requested_notional_usd > permission.maximum_notional_usd
    ):
        raise PermissionError("Requested notional exceeds approved execution mandate")
