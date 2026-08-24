from __future__ import annotations

from dataclasses import dataclass
from typing import Protocol

from .exchange_adapter import ExchangeExecutionAdapter, ExecutionMode


PRIVATE_ADAPTER_VERSION = "private-exchange-adapters-v1"


@dataclass(slots=True, frozen=True)
class PrivateAdapterCapabilities:
    venue: str
    account_read: bool
    trade: bool
    cancel_replace: bool
    websocket_user_stream: bool
    position_reconciliation: bool
    protective_reduce_only: bool
    withdrawal_supported: bool = False
    version: str = PRIVATE_ADAPTER_VERSION


class PrivateExchangeAdapter(ExchangeExecutionAdapter, Protocol):
    capabilities: PrivateAdapterCapabilities

    def healthcheck(self) -> bool: ...
    def fetch_positions(self) -> tuple[dict, ...]: ...
    def fetch_open_orders(self) -> tuple[dict, ...]: ...
    def fetch_recent_fills(self, *, since_sequence: int | None = None) -> tuple[dict, ...]: ...


class _DisabledPrivateAdapter:
    capabilities: PrivateAdapterCapabilities

    def __init__(self, venue: str):
        self.capabilities = PrivateAdapterCapabilities(
            venue=venue,
            account_read=True,
            trade=True,
            cancel_replace=True,
            websocket_user_stream=True,
            position_reconciliation=True,
            protective_reduce_only=True,
        )

    def _disabled(self):
        raise RuntimeError(
            f"{self.capabilities.venue} private execution adapter is a production scaffold only; "
            "credentials, signing, venue semantics and sandbox/live verification are required before activation"
        )

    def healthcheck(self) -> bool:
        return False

    def fetch_positions(self) -> tuple[dict, ...]:
        self._disabled()

    def fetch_open_orders(self) -> tuple[dict, ...]:
        self._disabled()

    def fetch_recent_fills(self, *, since_sequence: int | None = None) -> tuple[dict, ...]:
        self._disabled()

    def submit_order(self, *args, **kwargs):
        self._disabled()

    def cancel_order(self, *args, **kwargs):
        self._disabled()

    def replace_order(self, *args, **kwargs):
        self._disabled()


class BinancePrivateAdapter(_DisabledPrivateAdapter):
    def __init__(self):
        super().__init__("binance")


class BybitPrivateAdapter(_DisabledPrivateAdapter):
    def __init__(self):
        super().__init__("bybit")


class OkxPrivateAdapter(_DisabledPrivateAdapter):
    def __init__(self):
        super().__init__("okx")


def assert_private_adapter_canary_ready(adapter: PrivateExchangeAdapter, *, mode: ExecutionMode) -> None:
    caps = adapter.capabilities
    if caps.withdrawal_supported:
        raise PermissionError("VETO private adapters must never support withdrawals")
    if mode in (ExecutionMode.LIVE_CANARY, ExecutionMode.AUTONOMOUS):
        required = (
            caps.account_read,
            caps.trade,
            caps.cancel_replace,
            caps.websocket_user_stream,
            caps.position_reconciliation,
            caps.protective_reduce_only,
        )
        if not all(required):
            raise RuntimeError(f"{caps.venue} private adapter is missing live safety capabilities")
        if not adapter.healthcheck():
            raise RuntimeError(f"{caps.venue} private adapter has not passed runtime health verification")
