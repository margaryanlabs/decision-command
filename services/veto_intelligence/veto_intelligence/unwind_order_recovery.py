from __future__ import annotations

from dataclasses import dataclass
from typing import Literal, Mapping

from .execution import ExchangeAdapter

RecoveredOrderState = Literal["FILLED","OPEN","CANCELLED","REJECTED","UNKNOWN"]


@dataclass(frozen=True)
class RecoveredOrder:
    state: RecoveredOrderState
    raw: Mapping[str, object]
    reason: str


async def recover_order_state(*, adapter: ExchangeAdapter, symbol: str, client_order_id: str) -> RecoveredOrder:
    """Resolve a previously submitted unwind order without ever re-submitting it.

    Network timeout / process crash after venue acceptance is the classic duplicate-order
    hazard. Recovery therefore performs a venue lookup only. UNKNOWN is fail-closed and
    must be reconciled before any subsequent unwind step is allowed.
    """
    try:
        raw = await adapter.get_order(symbol, client_order_id)
    except Exception as exc:
        return RecoveredOrder("UNKNOWN", {}, f"venue lookup failed: {exc}")

    status = str(raw.get("status") or raw.get("orderStatus") or raw.get("state") or "").upper()
    if status in {"FILLED","FULLY_FILLED"}:
        return RecoveredOrder("FILLED", raw, "Venue confirms unwind order filled.")
    if status in {"NEW","OPEN","PARTIALLY_FILLED","PARTIALLYFILLED","LIVE"}:
        return RecoveredOrder("OPEN", raw, "Venue confirms unwind order still open/partial.")
    if status in {"CANCELED","CANCELLED"}:
        return RecoveredOrder("CANCELLED", raw, "Venue confirms unwind order cancelled.")
    if status in {"REJECTED","EXPIRED"}:
        return RecoveredOrder("REJECTED", raw, "Venue confirms unwind order rejected/expired.")
    return RecoveredOrder("UNKNOWN", raw, f"Unrecognized venue order state: {status or 'missing'}")
