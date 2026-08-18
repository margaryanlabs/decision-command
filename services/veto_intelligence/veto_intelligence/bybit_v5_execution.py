from __future__ import annotations

from dataclasses import dataclass
from hashlib import sha256
import hashlib
import hmac
import json
from typing import Mapping, Protocol
from urllib.parse import urlencode

from .exchange_adapter import (
    ExchangeExecutionAdapter,
    ExchangeOrderRequest,
    ExchangeOrderSnapshot,
    ExchangeOrderType,
    ExchangePositionSnapshot,
)
from .trading_bot import TradeSide


BYBIT_V5_EXECUTION_VERSION = "bybit-v5-execution-v1"
BYBIT_TESTNET_BASE_URL = "https://api-testnet.bybit.com"
BYBIT_MAINNET_BASE_URL = "https://api.bybit.com"


class BybitTransport(Protocol):
    def request(
        self,
        *,
        method: str,
        path: str,
        headers: Mapping[str, str],
        query: Mapping[str, str] | None = None,
        body: Mapping[str, object] | None = None,
    ) -> Mapping[str, object]: ...


@dataclass(slots=True, frozen=True)
class BybitCredentialMaterial:
    api_key: str
    api_secret: str


class BybitCredentialResolver(Protocol):
    def resolve(self, credential_ref: str) -> BybitCredentialMaterial: ...


@dataclass(slots=True, frozen=True)
class BybitConfig:
    credential_ref: str
    category: str = "linear"
    recv_window_ms: int = 5000
    testnet: bool = True
    allow_mainnet: bool = False

    @property
    def base_url(self) -> str:
        if not self.testnet and not self.allow_mainnet:
            raise PermissionError("Bybit mainnet execution is blocked unless allow_mainnet=True is explicitly set server-side")
        return BYBIT_TESTNET_BASE_URL if self.testnet else BYBIT_MAINNET_BASE_URL


def canonical_json(payload: Mapping[str, object] | None) -> str:
    return "" if payload is None else json.dumps(payload, separators=(",", ":"), sort_keys=True)


def canonical_query(query: Mapping[str, str] | None) -> str:
    return "" if not query else urlencode(sorted(query.items()))


def sign_bybit_hmac(
    *,
    api_key: str,
    api_secret: str,
    timestamp_ms: int,
    recv_window_ms: int,
    query: Mapping[str, str] | None = None,
    body: Mapping[str, object] | None = None,
) -> str:
    if query and body:
        raise ValueError("Bybit signing payload must be either query or body, not both")
    payload = canonical_query(query) if query else canonical_json(body)
    plain = f"{timestamp_ms}{api_key}{recv_window_ms}{payload}"
    return hmac.new(api_secret.encode(), plain.encode(), hashlib.sha256).hexdigest()


def _side(side: TradeSide) -> str:
    return "Buy" if side is TradeSide.LONG else "Sell"


def _order_type(order_type: ExchangeOrderType) -> str:
    if order_type is ExchangeOrderType.MARKET:
        return "Market"
    if order_type is ExchangeOrderType.LIMIT:
        return "Limit"
    if order_type in (ExchangeOrderType.STOP_MARKET, ExchangeOrderType.TAKE_PROFIT_MARKET):
        return "Market"
    raise ValueError(f"Unsupported Bybit order type: {order_type}")


def build_bybit_order_body(request: ExchangeOrderRequest, *, category: str = "linear") -> dict[str, object]:
    body: dict[str, object] = {
        "category": category,
        "symbol": request.symbol.upper(),
        "side": _side(request.side),
        "orderType": _order_type(request.order_type),
        "qty": format(request.quantity, ".12g"),
        "orderLinkId": request.client_order_id[:36],
        "reduceOnly": bool(request.reduce_only),
    }
    if request.price is not None:
        body["price"] = format(request.price, ".12g")
    if request.trigger_price is not None:
        body["triggerPrice"] = format(request.trigger_price, ".12g")
        body["triggerDirection"] = 1 if (
            request.side is TradeSide.LONG and request.order_type is ExchangeOrderType.STOP_MARKET
        ) or (
            request.side is TradeSide.SHORT and request.order_type is ExchangeOrderType.TAKE_PROFIT_MARKET
        ) else 2
        body["triggerBy"] = "MarkPrice"
    if request.reduce_only and request.trigger_price is not None:
        body["closeOnTrigger"] = True
    return body


def _float(value: object) -> float:
    try:
        return float(value or 0)
    except (TypeError, ValueError):
        return 0.0


def parse_bybit_order(row: Mapping[str, object], *, venue: str = "bybit") -> ExchangeOrderSnapshot:
    side = TradeSide.LONG if row.get("side") == "Buy" else TradeSide.SHORT
    avg = _float(row.get("avgPrice"))
    return ExchangeOrderSnapshot(
        venue=venue,
        exchange_order_id=str(row.get("orderId") or ""),
        client_order_id=str(row.get("orderLinkId") or ""),
        symbol=str(row.get("symbol") or ""),
        side=side,
        state=str(row.get("orderStatus") or "UNKNOWN"),
        quantity=_float(row.get("qty")),
        filled_quantity=_float(row.get("cumExecQty")),
        average_fill_price=avg or None,
        reduce_only=bool(row.get("reduceOnly", False)),
        sequence=int(row["updatedTime"]) if str(row.get("updatedTime") or "").isdigit() else None,
    )


def parse_bybit_position(row: Mapping[str, object], *, venue: str = "bybit") -> ExchangePositionSnapshot:
    qty = _float(row.get("size"))
    if row.get("side") == "Sell":
        qty *= -1
    entry = _float(row.get("avgPrice"))
    pnl = row.get("unrealisedPnl")
    return ExchangePositionSnapshot(
        venue=venue,
        symbol=str(row.get("symbol") or ""),
        signed_quantity=qty,
        average_entry_price=entry or None,
        unrealized_pnl_usd=None if pnl in (None, "") else _float(pnl),
    )


def parse_bybit_private_ws(message: Mapping[str, object]) -> tuple[str, tuple[Mapping[str, object], ...]]:
    topic = str(message.get("topic") or "")
    raw = message.get("data")
    if not isinstance(raw, list):
        return topic, ()
    return topic, tuple(row for row in raw if isinstance(row, Mapping))


def _require_ok(payload: Mapping[str, object]) -> Mapping[str, object]:
    code = int(payload.get("retCode") or 0)
    if code != 0:
        raise RuntimeError(f"Bybit API error {code}: {payload.get('retMsg')}")
    result = payload.get("result")
    return result if isinstance(result, Mapping) else {}


@dataclass(slots=True)
class BybitV5ExecutionAdapter(ExchangeExecutionAdapter):
    transport: BybitTransport
    credentials: BybitCredentialResolver
    config: BybitConfig
    clock_ms: callable
    venue: str = "bybit"

    def _request(
        self,
        *,
        method: str,
        path: str,
        query: Mapping[str, str] | None = None,
        body: Mapping[str, object] | None = None,
    ) -> Mapping[str, object]:
        material = self.credentials.resolve(self.config.credential_ref)
        timestamp = int(self.clock_ms())
        signature = sign_bybit_hmac(
            api_key=material.api_key,
            api_secret=material.api_secret,
            timestamp_ms=timestamp,
            recv_window_ms=self.config.recv_window_ms,
            query=query,
            body=body,
        )
        headers = {
            "X-BAPI-API-KEY": material.api_key,
            "X-BAPI-TIMESTAMP": str(timestamp),
            "X-BAPI-RECV-WINDOW": str(self.config.recv_window_ms),
            "X-BAPI-SIGN": signature,
            "Content-Type": "application/json",
        }
        payload = self.transport.request(method=method, path=path, headers=headers, query=query, body=body)
        _require_ok(payload)
        return payload

    def healthcheck(self) -> bool:
        try:
            payload = self._request(method="GET", path="/v5/position/list", query={"category": self.config.category, "settleCoin": "USDT"})
            _require_ok(payload)
            return True
        except Exception:
            return False

    def submit_order(self, request: ExchangeOrderRequest) -> ExchangeOrderSnapshot:
        body = build_bybit_order_body(request, category=self.config.category)
        payload = self._request(method="POST", path="/v5/order/create", body=body)
        result = _require_ok(payload)
        order_id = str(result.get("orderId") or "")
        return ExchangeOrderSnapshot(self.venue, order_id, str(result.get("orderLinkId") or request.client_order_id), request.symbol, request.side, "ACKNOWLEDGED", request.quantity, 0.0, None, request.reduce_only)

    def cancel_order(self, *, symbol: str, client_order_id: str) -> ExchangeOrderSnapshot:
        body = {"category": self.config.category, "symbol": symbol.upper(), "orderLinkId": client_order_id[:36]}
        payload = self._request(method="POST", path="/v5/order/cancel", body=body)
        result = _require_ok(payload)
        return ExchangeOrderSnapshot(self.venue, str(result.get("orderId") or ""), str(result.get("orderLinkId") or client_order_id), symbol, TradeSide.LONG, "CANCEL_PENDING", 0.0, 0.0, None, False)

    def replace_order(self, request: ExchangeOrderRequest) -> ExchangeOrderSnapshot:
        body = build_bybit_order_body(request, category=self.config.category)
        body.pop("side", None)
        body.pop("orderType", None)
        body.pop("reduceOnly", None)
        body["orderLinkId"] = request.client_order_id[:36]
        payload = self._request(method="POST", path="/v5/order/amend", body=body)
        result = _require_ok(payload)
        return ExchangeOrderSnapshot(self.venue, str(result.get("orderId") or ""), str(result.get("orderLinkId") or request.client_order_id), request.symbol, request.side, "REPLACE_PENDING", request.quantity, 0.0, None, request.reduce_only)

    def fetch_open_orders(self, *, symbol: str | None = None) -> tuple[ExchangeOrderSnapshot, ...]:
        query = {"category": self.config.category}
        if symbol:
            query["symbol"] = symbol.upper()
        result = _require_ok(self._request(method="GET", path="/v5/order/realtime", query=query))
        rows = result.get("list")
        return tuple(parse_bybit_order(row) for row in rows if isinstance(row, Mapping)) if isinstance(rows, list) else ()

    def fetch_order(self, *, symbol: str, client_order_id: str) -> ExchangeOrderSnapshot | None:
        query = {"category": self.config.category, "symbol": symbol.upper(), "orderLinkId": client_order_id[:36]}
        result = _require_ok(self._request(method="GET", path="/v5/order/realtime", query=query))
        rows = result.get("list")
        if not isinstance(rows, list) or not rows:
            return None
        row = rows[0]
        return parse_bybit_order(row) if isinstance(row, Mapping) else None

    def fetch_positions(self) -> tuple[ExchangePositionSnapshot, ...]:
        result = _require_ok(self._request(method="GET", path="/v5/position/list", query={"category": self.config.category, "settleCoin": "USDT"}))
        rows = result.get("list")
        return tuple(parse_bybit_position(row) for row in rows if isinstance(row, Mapping)) if isinstance(rows, list) else ()

    def fetch_recent_fills(self, *, symbol: str | None = None, limit: int = 100) -> tuple[Mapping[str, object], ...]:
        query = {"category": self.config.category, "limit": str(min(max(limit, 1), 100))}
        if symbol:
            query["symbol"] = symbol.upper()
        result = _require_ok(self._request(method="GET", path="/v5/execution/list", query=query))
        rows = result.get("list")
        return tuple(row for row in rows if isinstance(row, Mapping)) if isinstance(rows, list) else ()


def deterministic_bybit_ws_req_id(*, operation: str, client_order_id: str) -> str:
    digest = sha256(f"{operation}:{client_order_id}".encode()).hexdigest()[:20]
    return f"veto-{operation[:6]}-{digest}"[:36]
