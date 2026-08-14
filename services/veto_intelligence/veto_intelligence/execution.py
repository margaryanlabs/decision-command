from __future__ import annotations

import asyncio
import hashlib
import hmac
import json
import time
import uuid
from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from decimal import Decimal, ROUND_DOWN
from typing import Any, Literal, Mapping
from urllib.parse import urlencode

import httpx

ExchangeName = Literal["binance", "bybit", "okx"]
OrderSide = Literal["BUY", "SELL"]
OrderType = Literal["MARKET", "LIMIT"]
TimeInForce = Literal["GTC", "IOC", "FOK", "POST_ONLY"]
OrderStatus = Literal[
    "PENDING_SUBMIT",
    "ACCEPTED",
    "PARTIALLY_FILLED",
    "FILLED",
    "CANCELLED",
    "REJECTED",
    "UNKNOWN",
]
ExecutionEnvironment = Literal["PAPER", "SHADOW", "LIVE"]


@dataclass(frozen=True)
class InstrumentRules:
    symbol: str
    tick_size: Decimal
    step_size: Decimal
    min_qty: Decimal
    min_notional: Decimal

    def quantize_price(self, value: Decimal) -> Decimal:
        if self.tick_size <= 0:
            return value
        return (value / self.tick_size).to_integral_value(rounding=ROUND_DOWN) * self.tick_size

    def quantize_qty(self, value: Decimal) -> Decimal:
        if self.step_size <= 0:
            return value
        return (value / self.step_size).to_integral_value(rounding=ROUND_DOWN) * self.step_size


@dataclass(frozen=True)
class ExecutionCredentials:
    api_key: str
    api_secret: str
    passphrase: str | None = None
    trade_enabled: bool = False
    withdrawals_enabled: bool = False
    ip_restricted: bool = False
    testnet: bool = True

    def assert_live_safe(self) -> None:
        if not self.trade_enabled:
            raise PermissionError("API credential does not have trading permission.")
        if self.withdrawals_enabled:
            raise PermissionError("LIVE execution refuses credentials with withdrawal permission.")
        if not self.ip_restricted:
            raise PermissionError("LIVE execution requires an IP-restricted API credential.")


@dataclass(frozen=True)
class OrderIntent:
    symbol: str
    side: OrderSide
    order_type: OrderType
    quantity: Decimal
    price: Decimal | None = None
    time_in_force: TimeInForce = "GTC"
    reduce_only: bool = False
    stop_loss: Decimal | None = None
    take_profit: Decimal | None = None
    leverage: int = 1
    client_order_id: str = field(default_factory=lambda: f"veto-{uuid.uuid4().hex[:24]}")


@dataclass(frozen=True)
class OrderReceipt:
    exchange: ExchangeName
    symbol: str
    client_order_id: str
    exchange_order_id: str | None
    status: OrderStatus
    submitted_at_ms: int
    raw: Mapping[str, Any]


@dataclass(frozen=True)
class ExecutionGate:
    decision: Literal["ENTER_LONG", "ENTER_SHORT", "WAIT", "VETO"]
    firewall_state: Literal["ALLOW", "WAIT", "MODIFY", "VETO"]
    proof_eligible: bool
    market_fresh: bool
    account_fresh: bool
    venue_healthy: bool
    daily_loss_limit_breached: bool
    consecutive_loss_limit_breached: bool
    max_leverage: int

    def assert_can_submit(self, intent: OrderIntent, environment: ExecutionEnvironment) -> None:
        if self.decision not in {"ENTER_LONG", "ENTER_SHORT"}:
            raise PermissionError(f"Decision {self.decision} cannot create an order.")
        if self.firewall_state != "ALLOW":
            raise PermissionError(f"Decision Firewall is {self.firewall_state}, not ALLOW.")
        if not self.market_fresh or not self.account_fresh:
            raise PermissionError("Observed market/account state is stale or missing.")
        if not self.venue_healthy:
            raise PermissionError("Execution venue is degraded or unavailable.")
        if self.daily_loss_limit_breached or self.consecutive_loss_limit_breached:
            raise PermissionError("Portfolio circuit breaker is active.")
        if intent.leverage > self.max_leverage:
            raise PermissionError(f"Requested leverage {intent.leverage}x exceeds governor cap {self.max_leverage}x.")
        if environment == "LIVE" and not self.proof_eligible:
            raise PermissionError("LIVE capital is blocked until proof-of-edge governance is eligible.")


class ExchangeAdapter(ABC):
    name: ExchangeName

    def __init__(self, credentials: ExecutionCredentials, timeout_seconds: float = 5.0):
        self.credentials = credentials
        self.client = httpx.AsyncClient(timeout=httpx.Timeout(timeout_seconds))

    async def close(self) -> None:
        await self.client.aclose()

    @abstractmethod
    async def place_order(self, intent: OrderIntent) -> OrderReceipt: ...

    @abstractmethod
    async def cancel_order(self, symbol: str, client_order_id: str) -> Mapping[str, Any]: ...

    @abstractmethod
    async def get_order(self, symbol: str, client_order_id: str) -> Mapping[str, Any]: ...

    @abstractmethod
    async def set_leverage(self, symbol: str, leverage: int) -> Mapping[str, Any]: ...


class BinanceUsdMAdapter(ExchangeAdapter):
    name: ExchangeName = "binance"

    @property
    def base_url(self) -> str:
        return "https://demo-fapi.binance.com" if self.credentials.testnet else "https://fapi.binance.com"

    def _sign(self, params: dict[str, Any]) -> str:
        query = urlencode(params, doseq=True)
        return hmac.new(self.credentials.api_secret.encode(), query.encode(), hashlib.sha256).hexdigest()

    async def _request(self, method: str, path: str, params: dict[str, Any]) -> dict[str, Any]:
        payload = {**params, "timestamp": int(time.time() * 1000), "recvWindow": 5000}
        payload["signature"] = self._sign(payload)
        response = await self.client.request(
            method,
            f"{self.base_url}{path}",
            params=payload,
            headers={"X-MBX-APIKEY": self.credentials.api_key},
        )
        response.raise_for_status()
        return response.json()

    async def set_leverage(self, symbol: str, leverage: int) -> Mapping[str, Any]:
        return await self._request("POST", "/fapi/v1/leverage", {"symbol": symbol, "leverage": leverage})

    async def place_order(self, intent: OrderIntent) -> OrderReceipt:
        params: dict[str, Any] = {
            "symbol": intent.symbol,
            "side": intent.side,
            "type": intent.order_type,
            "quantity": str(intent.quantity),
            "newClientOrderId": intent.client_order_id,
            "reduceOnly": "true" if intent.reduce_only else "false",
            "newOrderRespType": "RESULT",
        }
        if intent.order_type == "LIMIT":
            if intent.price is None:
                raise ValueError("LIMIT order requires price.")
            params.update(price=str(intent.price), timeInForce="GTX" if intent.time_in_force == "POST_ONLY" else intent.time_in_force)
        raw = await self._request("POST", "/fapi/v1/order", params)
        return OrderReceipt(
            exchange=self.name,
            symbol=intent.symbol,
            client_order_id=intent.client_order_id,
            exchange_order_id=str(raw.get("orderId")) if raw.get("orderId") is not None else None,
            status=_normalize_binance_status(str(raw.get("status", "NEW"))),
            submitted_at_ms=int(time.time() * 1000),
            raw=raw,
        )

    async def cancel_order(self, symbol: str, client_order_id: str) -> Mapping[str, Any]:
        return await self._request("DELETE", "/fapi/v1/order", {"symbol": symbol, "origClientOrderId": client_order_id})

    async def get_order(self, symbol: str, client_order_id: str) -> Mapping[str, Any]:
        return await self._request("GET", "/fapi/v1/order", {"symbol": symbol, "origClientOrderId": client_order_id})


class BybitLinearAdapter(ExchangeAdapter):
    name: ExchangeName = "bybit"

    @property
    def base_url(self) -> str:
        return "https://api-testnet.bybit.com" if self.credentials.testnet else "https://api.bybit.com"

    def _signature(self, timestamp: str, recv_window: str, body: str) -> str:
        message = f"{timestamp}{self.credentials.api_key}{recv_window}{body}"
        return hmac.new(self.credentials.api_secret.encode(), message.encode(), hashlib.sha256).hexdigest()

    async def _post(self, path: str, payload: dict[str, Any]) -> dict[str, Any]:
        body = json.dumps(payload, separators=(",", ":"))
        ts = str(int(time.time() * 1000)); recv_window = "5000"
        response = await self.client.post(
            f"{self.base_url}{path}",
            content=body,
            headers={
                "X-BAPI-API-KEY": self.credentials.api_key,
                "X-BAPI-TIMESTAMP": ts,
                "X-BAPI-RECV-WINDOW": recv_window,
                "X-BAPI-SIGN": self._signature(ts, recv_window, body),
                "Content-Type": "application/json",
            },
        )
        response.raise_for_status(); raw = response.json()
        if int(raw.get("retCode", 0)) != 0:
            raise RuntimeError(f"Bybit error {raw.get('retCode')}: {raw.get('retMsg')}")
        return raw

    async def _get(self, path: str, params: dict[str, Any]) -> dict[str, Any]:
        query = urlencode(params)
        ts = str(int(time.time() * 1000)); recv_window = "5000"
        message = f"{ts}{self.credentials.api_key}{recv_window}{query}"
        signature = hmac.new(self.credentials.api_secret.encode(), message.encode(), hashlib.sha256).hexdigest()
        response = await self.client.get(
            f"{self.base_url}{path}?{query}",
            headers={"X-BAPI-API-KEY": self.credentials.api_key,"X-BAPI-TIMESTAMP":ts,"X-BAPI-RECV-WINDOW":recv_window,"X-BAPI-SIGN":signature},
        )
        response.raise_for_status(); raw=response.json()
        if int(raw.get("retCode",0)) != 0: raise RuntimeError(f"Bybit error {raw.get('retCode')}: {raw.get('retMsg')}")
        return raw

    async def set_leverage(self, symbol: str, leverage: int) -> Mapping[str, Any]:
        return await self._post("/v5/position/set-leverage", {"category":"linear","symbol":symbol,"buyLeverage":str(leverage),"sellLeverage":str(leverage)})

    async def place_order(self, intent: OrderIntent) -> OrderReceipt:
        payload: dict[str, Any] = {
            "category":"linear","symbol":intent.symbol,"side":"Buy" if intent.side=="BUY" else "Sell",
            "orderType": "Market" if intent.order_type=="MARKET" else "Limit","qty":str(intent.quantity),
            "orderLinkId":intent.client_order_id,"reduceOnly":intent.reduce_only,"positionIdx":0,
        }
        if intent.order_type == "LIMIT":
            if intent.price is None: raise ValueError("LIMIT order requires price.")
            payload["price"] = str(intent.price)
            payload["timeInForce"] = "PostOnly" if intent.time_in_force == "POST_ONLY" else intent.time_in_force
        if intent.take_profit is not None: payload["takeProfit"] = str(intent.take_profit)
        if intent.stop_loss is not None: payload["stopLoss"] = str(intent.stop_loss)
        raw=await self._post("/v5/order/create",payload); result=raw.get("result") or {}
        return OrderReceipt(self.name,intent.symbol,intent.client_order_id,result.get("orderId"),"ACCEPTED",int(time.time()*1000),raw)

    async def cancel_order(self, symbol: str, client_order_id: str) -> Mapping[str, Any]:
        return await self._post("/v5/order/cancel",{"category":"linear","symbol":symbol,"orderLinkId":client_order_id})

    async def get_order(self, symbol: str, client_order_id: str) -> Mapping[str, Any]:
        return await self._get("/v5/order/realtime",{"category":"linear","symbol":symbol,"orderLinkId":client_order_id})


class OkxSwapAdapter(ExchangeAdapter):
    name: ExchangeName = "okx"

    @property
    def base_url(self) -> str:
        return "https://www.okx.com"

    def _headers(self, method: str, path: str, body: str = "") -> dict[str, str]:
        from base64 import b64encode
        from datetime import datetime, timezone

        ts = datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")
        prehash = f"{ts}{method.upper()}{path}{body}"
        signature = b64encode(hmac.new(self.credentials.api_secret.encode(), prehash.encode(), hashlib.sha256).digest()).decode()
        headers={"OK-ACCESS-KEY":self.credentials.api_key,"OK-ACCESS-SIGN":signature,"OK-ACCESS-TIMESTAMP":ts,"OK-ACCESS-PASSPHRASE":self.credentials.passphrase or "","Content-Type":"application/json"}
        if self.credentials.testnet: headers["x-simulated-trading"]="1"
        return headers

    async def _post(self, path: str, payload: dict[str, Any]) -> dict[str, Any]:
        body=json.dumps(payload,separators=(",",":")); response=await self.client.post(f"{self.base_url}{path}",content=body,headers=self._headers("POST",path,body)); response.raise_for_status(); raw=response.json()
        if str(raw.get("code","0")) != "0": raise RuntimeError(f"OKX error {raw.get('code')}: {raw.get('msg')}")
        return raw

    async def _get(self, path: str, params: dict[str, Any]) -> dict[str, Any]:
        query=urlencode(params); signed_path=f"{path}?{query}"; response=await self.client.get(f"{self.base_url}{signed_path}",headers=self._headers("GET",signed_path)); response.raise_for_status(); raw=response.json()
        if str(raw.get("code","0")) != "0": raise RuntimeError(f"OKX error {raw.get('code')}: {raw.get('msg')}")
        return raw

    async def set_leverage(self, symbol: str, leverage: int) -> Mapping[str, Any]:
        return await self._post("/api/v5/account/set-leverage",{"instId":symbol,"lever":str(leverage),"mgnMode":"isolated"})

    async def place_order(self, intent: OrderIntent) -> OrderReceipt:
        payload={"instId":intent.symbol,"tdMode":"isolated","clOrdId":intent.client_order_id,"side":"buy" if intent.side=="BUY" else "sell","ordType":"market" if intent.order_type=="MARKET" else ("post_only" if intent.time_in_force=="POST_ONLY" else "limit"),"sz":str(intent.quantity),"reduceOnly":intent.reduce_only}
        if intent.order_type=="LIMIT":
            if intent.price is None: raise ValueError("LIMIT order requires price.")
            payload["px"]=str(intent.price)
        raw=await self._post("/api/v5/trade/order",payload); row=(raw.get("data") or [{}])[0]
        if str(row.get("sCode","0")) != "0": raise RuntimeError(f"OKX order rejected {row.get('sCode')}: {row.get('sMsg')}")
        return OrderReceipt(self.name,intent.symbol,intent.client_order_id,row.get("ordId"),"ACCEPTED",int(time.time()*1000),raw)

    async def cancel_order(self, symbol: str, client_order_id: str) -> Mapping[str, Any]:
        return await self._post("/api/v5/trade/cancel-order",{"instId":symbol,"clOrdId":client_order_id})

    async def get_order(self, symbol: str, client_order_id: str) -> Mapping[str, Any]:
        return await self._get("/api/v5/trade/order",{"instId":symbol,"clOrdId":client_order_id})


class PaperAdapter(ExchangeAdapter):
    name: ExchangeName = "bybit"

    def __init__(self, fill_delay_ms: int = 25):
        self.credentials = ExecutionCredentials("paper", "paper", testnet=True)
        self.fill_delay_ms = fill_delay_ms
        self.orders: dict[str, dict[str, Any]] = {}

    async def close(self) -> None: return None
    async def set_leverage(self, symbol: str, leverage: int) -> Mapping[str, Any]: return {"symbol":symbol,"leverage":leverage,"paper":True}

    async def place_order(self, intent: OrderIntent) -> OrderReceipt:
        now=int(time.time()*1000); row={"symbol":intent.symbol,"clientOrderId":intent.client_order_id,"status":"ACCEPTED","intent":intent}
        self.orders[intent.client_order_id]=row
        await asyncio.sleep(self.fill_delay_ms/1000)
        row["status"]="FILLED"
        return OrderReceipt("bybit",intent.symbol,intent.client_order_id,f"paper-{uuid.uuid4().hex[:16]}","FILLED",now,{"paper":True,"status":"FILLED"})

    async def cancel_order(self, symbol: str, client_order_id: str) -> Mapping[str, Any]:
        row=self.orders.get(client_order_id)
        if row: row["status"]="CANCELLED"
        return {"paper":True,"status":"CANCELLED","clientOrderId":client_order_id}

    async def get_order(self, symbol: str, client_order_id: str) -> Mapping[str, Any]:
        row=self.orders.get(client_order_id)
        return {"paper":True,"status":row.get("status","UNKNOWN") if row else "UNKNOWN","clientOrderId":client_order_id}


class ExecutionEngine:
    def __init__(self, adapter: ExchangeAdapter, environment: ExecutionEnvironment):
        self.adapter=adapter; self.environment=environment; self._locks: dict[str, asyncio.Lock]={}

    def _lock(self, client_order_id: str) -> asyncio.Lock:
        return self._locks.setdefault(client_order_id,asyncio.Lock())

    async def submit(self, intent: OrderIntent, gate: ExecutionGate) -> OrderReceipt:
        gate.assert_can_submit(intent,self.environment)
        if self.environment == "LIVE": self.adapter.credentials.assert_live_safe()
        async with self._lock(intent.client_order_id):
            existing=await self.adapter.get_order(intent.symbol,intent.client_order_id)
            if _looks_existing(existing):
                return OrderReceipt(self.adapter.name,intent.symbol,intent.client_order_id,_extract_order_id(existing),_extract_status(existing),int(time.time()*1000),existing)
            await self.adapter.set_leverage(intent.symbol,intent.leverage)
            return await self.adapter.place_order(intent)

    async def reconcile(self, intent: OrderIntent, attempts: int = 6, interval_seconds: float = 0.5) -> Mapping[str, Any]:
        last: Mapping[str,Any]={}
        for _ in range(attempts):
            last=await self.adapter.get_order(intent.symbol,intent.client_order_id)
            status=_extract_status(last)
            if status in {"FILLED","CANCELLED","REJECTED"}: return last
            await asyncio.sleep(interval_seconds)
        return last


def _normalize_binance_status(status: str) -> OrderStatus:
    return {"NEW":"ACCEPTED","PARTIALLY_FILLED":"PARTIALLY_FILLED","FILLED":"FILLED","CANCELED":"CANCELLED","EXPIRED":"CANCELLED","REJECTED":"REJECTED"}.get(status,"UNKNOWN")  # type: ignore[return-value]


def _extract_status(raw: Mapping[str, Any]) -> OrderStatus:
    status=str(raw.get("status") or raw.get("orderStatus") or "").upper()
    if not status and isinstance(raw.get("result"),Mapping): status=str(raw["result"].get("orderStatus") or "").upper()
    if status in {"NEW","CREATED","UNTRIGGERED","ACTIVE"}: return "ACCEPTED"
    if status in {"PARTIALLYFILLED","PARTIALLY_FILLED"}: return "PARTIALLY_FILLED"
    if status in {"FILLED","FULLYFILLED"}: return "FILLED"
    if status in {"CANCELED","CANCELLED","DEACTIVATED","EXPIRED"}: return "CANCELLED"
    if status in {"REJECTED","FAILED"}: return "REJECTED"
    return "UNKNOWN"


def _looks_existing(raw: Mapping[str, Any]) -> bool:
    if not raw: return False
    if raw.get("orderId") or raw.get("ordId"): return True
    result=raw.get("result")
    if isinstance(result,Mapping) and result.get("orderId"): return True
    rows=raw.get("data") or (result.get("list") if isinstance(result,Mapping) else None)
    return bool(rows)


def _extract_order_id(raw: Mapping[str, Any]) -> str | None:
    value=raw.get("orderId") or raw.get("ordId")
    if value is not None: return str(value)
    result=raw.get("result")
    if isinstance(result,Mapping) and result.get("orderId") is not None: return str(result.get("orderId"))
    rows=raw.get("data") or (result.get("list") if isinstance(result,Mapping) else None)
    if isinstance(rows,list) and rows:
        value=rows[0].get("ordId") or rows[0].get("orderId")
        return str(value) if value is not None else None
    return None
