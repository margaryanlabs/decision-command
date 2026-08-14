from __future__ import annotations

import asyncio
from dataclasses import dataclass
from typing import Awaitable, Callable, Mapping, Any

from .execution import ExchangeAdapter, OrderIntent


@dataclass(frozen=True)
class RecoveryResult:
    client_order_id: str
    recovered: bool
    terminal: bool
    status: str
    attempts: int
    detail: str


class ExecutionRecoverySupervisor:
    """Restores exchange truth after process/network failure without blindly resubmitting exposure."""

    def __init__(self, adapter: ExchangeAdapter, incident: Callable[[str, str], Awaitable[None]] | None = None):
        self.adapter = adapter
        self.incident = incident

    async def recover_order(self, intent: OrderIntent, attempts: int = 8) -> RecoveryResult:
        last: Mapping[str, Any] = {}
        for attempt in range(1, attempts + 1):
            try:
                last = await self.adapter.get_order(intent.symbol, intent.client_order_id)
                status = self._status(last)
                if status != "UNKNOWN":
                    return RecoveryResult(
                        intent.client_order_id,
                        True,
                        status in {"FILLED", "CANCELLED", "REJECTED"},
                        status,
                        attempt,
                        "exchange order recovered by idempotency key",
                    )
            except asyncio.CancelledError:
                raise
            except Exception as exc:
                if self.incident:
                    await self.incident("RECONCILIATION_ERROR", f"{intent.client_order_id}: {exc}")
            await asyncio.sleep(min(4.0, 0.25 * (2 ** (attempt - 1))))
        if self.incident:
            await self.incident(
                "UNKNOWN_ORDER_STATE",
                f"{intent.client_order_id}: exchange truth unresolved; automatic resubmit prohibited",
            )
        return RecoveryResult(
            intent.client_order_id,
            False,
            False,
            "UNKNOWN",
            attempts,
            "fail-closed: operator/reconciliation loop must resolve before another submit",
        )

    async def recover_many(self, intents: list[OrderIntent], concurrency: int = 4) -> list[RecoveryResult]:
        semaphore = asyncio.Semaphore(concurrency)
        async def one(intent: OrderIntent) -> RecoveryResult:
            async with semaphore:
                return await self.recover_order(intent)
        return await asyncio.gather(*(one(intent) for intent in intents))

    @staticmethod
    def _status(raw: Mapping[str, Any]) -> str:
        if not raw:
            return "UNKNOWN"
        value = str(raw.get("status") or raw.get("orderStatus") or "").upper()
        result = raw.get("result")
        if not value and isinstance(result, Mapping):
            value = str(result.get("orderStatus") or result.get("status") or "").upper()
            rows = result.get("list")
            if not value and isinstance(rows, list) and rows:
                value = str(rows[0].get("orderStatus") or rows[0].get("status") or "").upper()
        rows = raw.get("data")
        if not value and isinstance(rows, list) and rows:
            value = str(rows[0].get("state") or rows[0].get("status") or "").upper()
        if value in {"NEW", "CREATED", "ACTIVE", "LIVE", "UNTRIGGERED"}:
            return "ACCEPTED"
        if value in {"PARTIALLY_FILLED", "PARTIALLYFILLED", "PARTIALLY-FILLED"}:
            return "PARTIALLY_FILLED"
        if value in {"FILLED", "FULLY_FILLED", "FULLYFILLED"}:
            return "FILLED"
        if value in {"CANCELLED", "CANCELED", "EXPIRED", "DEACTIVATED"}:
            return "CANCELLED"
        if value in {"REJECTED", "FAILED"}:
            return "REJECTED"
        return "UNKNOWN"
