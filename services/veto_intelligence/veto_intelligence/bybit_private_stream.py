from __future__ import annotations

from dataclasses import dataclass, replace
from enum import StrEnum
import hashlib
import hmac
from typing import Mapping

from .bybit_v5_execution import BybitCredentialResolver, BybitConfig, parse_bybit_order, parse_bybit_position
from .order_lifecycle import LifecycleEvent, OrderLifecycle, apply_order_event


BYBIT_PRIVATE_STREAM_VERSION = "bybit-private-stream-v1"
BYBIT_TESTNET_PRIVATE_WS = "wss://stream-testnet.bybit.com/v5/private"
BYBIT_MAINNET_PRIVATE_WS = "wss://stream.bybit.com/v5/private"


class BybitPrivateSessionState(StrEnum):
    DISCONNECTED = "DISCONNECTED"
    CONNECTING = "CONNECTING"
    AUTHENTICATING = "AUTHENTICATING"
    SUBSCRIBING = "SUBSCRIBING"
    LIVE = "LIVE"
    DEGRADED = "DEGRADED"
    HALTED = "HALTED"


@dataclass(slots=True, frozen=True)
class BybitPrivateSession:
    state: BybitPrivateSessionState = BybitPrivateSessionState.DISCONNECTED
    authenticated: bool = False
    subscribed: bool = False
    reconnect_attempts: int = 0
    last_message_ms: int | None = None
    last_auth_ms: int | None = None
    last_error: str | None = None
    version: str = BYBIT_PRIVATE_STREAM_VERSION


@dataclass(slots=True, frozen=True)
class BybitExecutionFill:
    execution_id: str
    order_id: str
    client_order_id: str
    symbol: str
    side: str
    price: float
    quantity: float
    fee: float
    execution_time_ms: int
    is_maker: bool


@dataclass(slots=True, frozen=True)
class BybitPrivateEventBatch:
    lifecycles: tuple[OrderLifecycle, ...]
    fills: tuple[BybitExecutionFill, ...]
    positions: tuple[object, ...]
    duplicate_or_unknown_rows: int = 0


def bybit_private_ws_url(config: BybitConfig) -> str:
    if not config.testnet and not config.allow_mainnet:
        raise PermissionError("Bybit mainnet private websocket is blocked unless allow_mainnet=True server-side")
    return BYBIT_TESTNET_PRIVATE_WS if config.testnet else BYBIT_MAINNET_PRIVATE_WS


def sign_bybit_ws_auth(*, api_secret: str, expires_ms: int) -> str:
    payload = f"GET/realtime{int(expires_ms)}"
    return hmac.new(api_secret.encode(), payload.encode(), hashlib.sha256).hexdigest()


def build_bybit_ws_auth_frame(*, api_key: str, api_secret: str, expires_ms: int, req_id: str = "veto-auth") -> dict[str, object]:
    return {
        "req_id": req_id,
        "op": "auth",
        "args": [api_key, int(expires_ms), sign_bybit_ws_auth(api_secret=api_secret, expires_ms=expires_ms)],
    }


def build_bybit_ws_subscribe_frame(*, category: str = "linear", req_id: str = "veto-private-sub") -> dict[str, object]:
    if category not in {"linear", "inverse", "spot", "option"}:
        raise ValueError("Unsupported Bybit private stream category")
    topics = [f"order.{category}", f"execution.{category}"]
    if category in {"linear", "inverse", "option"}:
        topics.append(f"position.{category}")
    return {"req_id": req_id, "op": "subscribe", "args": topics}


def mark_connecting(session: BybitPrivateSession) -> BybitPrivateSession:
    return replace(session, state=BybitPrivateSessionState.CONNECTING, last_error=None)


def mark_socket_open(session: BybitPrivateSession) -> BybitPrivateSession:
    return replace(session, state=BybitPrivateSessionState.AUTHENTICATING, last_error=None)


def handle_control_message(session: BybitPrivateSession, message: Mapping[str, object], *, now_ms: int) -> BybitPrivateSession:
    op = str(message.get("op") or "")
    success = message.get("success")
    if op == "auth":
        if success is True:
            return replace(session, state=BybitPrivateSessionState.SUBSCRIBING, authenticated=True, last_auth_ms=now_ms, last_message_ms=now_ms, last_error=None)
        return replace(session, state=BybitPrivateSessionState.HALTED, authenticated=False, last_message_ms=now_ms, last_error=str(message.get("ret_msg") or message.get("retMsg") or "BYBIT_WS_AUTH_FAILED"))
    if op == "subscribe":
        if success is True and session.authenticated:
            return replace(session, state=BybitPrivateSessionState.LIVE, subscribed=True, last_message_ms=now_ms, last_error=None)
        return replace(session, state=BybitPrivateSessionState.HALTED, subscribed=False, last_message_ms=now_ms, last_error=str(message.get("ret_msg") or message.get("retMsg") or "BYBIT_WS_SUBSCRIBE_FAILED"))
    if op in {"pong", "ping"} or message.get("type") == "pong":
        return replace(session, last_message_ms=now_ms)
    return replace(session, last_message_ms=now_ms)


def handle_disconnect(session: BybitPrivateSession, *, reason: str, maximum_reconnects: int = 8) -> BybitPrivateSession:
    attempts = session.reconnect_attempts + 1
    if attempts > maximum_reconnects:
        return replace(session, state=BybitPrivateSessionState.HALTED, authenticated=False, subscribed=False, reconnect_attempts=attempts, last_error=reason)
    return replace(session, state=BybitPrivateSessionState.DEGRADED, authenticated=False, subscribed=False, reconnect_attempts=attempts, last_error=reason)


def ready_for_reconnect(session: BybitPrivateSession) -> BybitPrivateSession:
    if session.state is BybitPrivateSessionState.HALTED:
        return session
    return replace(session, state=BybitPrivateSessionState.CONNECTING)


def session_is_stale(session: BybitPrivateSession, *, now_ms: int, stale_after_ms: int = 15_000) -> bool:
    return session.last_message_ms is None or now_ms - session.last_message_ms > stale_after_ms


def _float(value: object) -> float:
    try:
        return float(value or 0)
    except (TypeError, ValueError):
        return 0.0


def _int(value: object) -> int:
    try:
        return int(value or 0)
    except (TypeError, ValueError):
        return 0


def _order_status_event(status: str) -> LifecycleEvent | None:
    normalized = status.upper()
    if normalized in {"NEW", "CREATED", "UNTRIGGERED", "PARTIALLYFILLED"}:
        return LifecycleEvent.ACK
    if normalized == "FILLED":
        return LifecycleEvent.ACK
    if normalized in {"CANCELLED", "CANCELED"}:
        return LifecycleEvent.CANCEL_ACK
    if normalized in {"REJECTED", "DEACTIVATED"}:
        return LifecycleEvent.REJECT
    return None


def apply_bybit_order_row(order: OrderLifecycle, row: Mapping[str, object]) -> OrderLifecycle:
    snapshot = parse_bybit_order(row)
    sequence = snapshot.sequence or _int(row.get("updatedTime")) or order.last_sequence + 1
    event = _order_status_event(snapshot.state)
    current = order
    if event is not None:
        current = apply_order_event(current, event=event, sequence=sequence, exchange_order_id=snapshot.exchange_order_id or None)
    # Bybit order topic exposes cumulative quantity, so convert it to an incremental fill before applying.
    delta = max(0.0, snapshot.filled_quantity - current.filled_quantity)
    if delta > 0 and snapshot.average_fill_price:
        current = apply_order_event(current, event=LifecycleEvent.FILL, sequence=max(sequence + 1, current.last_sequence + 1), fill_quantity=delta, fill_price=snapshot.average_fill_price, exchange_order_id=snapshot.exchange_order_id or None)
    return current


def parse_execution_row(row: Mapping[str, object]) -> BybitExecutionFill | None:
    execution_id = str(row.get("execId") or "")
    order_id = str(row.get("orderId") or "")
    quantity = _float(row.get("execQty"))
    price = _float(row.get("execPrice"))
    if not execution_id or not order_id or quantity <= 0 or price <= 0:
        return None
    return BybitExecutionFill(
        execution_id=execution_id,
        order_id=order_id,
        client_order_id=str(row.get("orderLinkId") or ""),
        symbol=str(row.get("symbol") or ""),
        side=str(row.get("side") or ""),
        price=price,
        quantity=quantity,
        fee=_float(row.get("execFee")),
        execution_time_ms=_int(row.get("execTime")),
        is_maker=bool(row.get("isMaker", False)),
    )


def ingest_bybit_private_message(
    message: Mapping[str, object],
    *,
    orders_by_client_id: Mapping[str, OrderLifecycle],
    seen_execution_ids: set[str] | None = None,
) -> BybitPrivateEventBatch:
    topic = str(message.get("topic") or "")
    raw = message.get("data")
    rows = [row for row in raw if isinstance(row, Mapping)] if isinstance(raw, list) else []
    lifecycles: list[OrderLifecycle] = []
    fills: list[BybitExecutionFill] = []
    positions: list[object] = []
    ignored = 0
    seen = seen_execution_ids if seen_execution_ids is not None else set()

    if topic.startswith("order"):
        for row in rows:
            client_id = str(row.get("orderLinkId") or "")
            order = orders_by_client_id.get(client_id)
            if order is None:
                ignored += 1
                continue
            lifecycles.append(apply_bybit_order_row(order, row))
    elif topic.startswith("execution"):
        for row in rows:
            fill = parse_execution_row(row)
            if fill is None or fill.execution_id in seen:
                ignored += 1
                continue
            seen.add(fill.execution_id)
            fills.append(fill)
    elif topic.startswith("position"):
        for row in rows:
            positions.append(parse_bybit_position(row))
    else:
        ignored += len(rows)

    return BybitPrivateEventBatch(tuple(lifecycles), tuple(fills), tuple(positions), ignored)


def build_auth_from_resolver(*, credentials: BybitCredentialResolver, config: BybitConfig, expires_ms: int) -> dict[str, object]:
    material = credentials.resolve(config.credential_ref)
    return build_bybit_ws_auth_frame(api_key=material.api_key, api_secret=material.api_secret, expires_ms=expires_ms)
