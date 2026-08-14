from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Any, Mapping

from .execution import BinanceUsdMAdapter, BybitLinearAdapter, OkxSwapAdapter


@dataclass(frozen=True)
class ProtectiveOrderReceipt:
    exchange: str
    symbol: str
    stop_order_id: str | None
    take_profit_order_id: str | None
    stop_price: Decimal
    take_profit_price: Decimal | None
    covered_qty: Decimal
    raw: Mapping[str, Any]


class ExchangeProtectionManager:
    """Places and verifies exchange-side protection after an entry is confirmed filled.

    This manager intentionally operates after confirmed position state. Entry acknowledgement alone
    is not enough to arm protection. Callers must verify the resulting stop exists and covers the
    current absolute position quantity before allowing new risk.
    """

    async def place(
        self,
        *,
        adapter: object,
        symbol: str,
        position_side: str,
        quantity: Decimal,
        stop_price: Decimal,
        take_profit_price: Decimal | None,
    ) -> ProtectiveOrderReceipt:
        if quantity <= 0:
            raise ValueError("protective quantity must be positive")
        if stop_price <= 0:
            raise ValueError("stop price must be positive")
        if isinstance(adapter, BinanceUsdMAdapter):
            return await self._binance(adapter, symbol, position_side, quantity, stop_price, take_profit_price)
        if isinstance(adapter, BybitLinearAdapter):
            return await self._bybit(adapter, symbol, position_side, quantity, stop_price, take_profit_price)
        if isinstance(adapter, OkxSwapAdapter):
            return await self._okx(adapter, symbol, position_side, quantity, stop_price, take_profit_price)
        raise TypeError(f"unsupported protection adapter: {type(adapter).__name__}")

    async def flatten(self, *, adapter: object, symbol: str, position_side: str, quantity: Decimal) -> Mapping[str, Any]:
        if quantity <= 0:
            return {"status": "NO_POSITION"}
        close_side = "SELL" if position_side.upper() in {"LONG", "BUY"} else "BUY"
        if isinstance(adapter, BinanceUsdMAdapter):
            return await adapter._request("POST", "/fapi/v1/order", {
                "symbol": symbol,
                "side": close_side,
                "type": "MARKET",
                "quantity": str(quantity),
                "reduceOnly": "true",
                "newOrderRespType": "RESULT",
            })
        if isinstance(adapter, BybitLinearAdapter):
            return await adapter._post("/v5/order/create", {
                "category": "linear",
                "symbol": symbol,
                "side": "Sell" if close_side == "SELL" else "Buy",
                "orderType": "Market",
                "qty": str(quantity),
                "reduceOnly": True,
                "positionIdx": 0,
            })
        if isinstance(adapter, OkxSwapAdapter):
            return await adapter._post("/api/v5/trade/order", {
                "instId": symbol,
                "tdMode": "isolated",
                "side": "sell" if close_side == "SELL" else "buy",
                "ordType": "market",
                "sz": str(quantity),
                "reduceOnly": True,
            })
        raise TypeError(f"unsupported flatten adapter: {type(adapter).__name__}")

    async def _binance(self, adapter: BinanceUsdMAdapter, symbol: str, side: str, quantity: Decimal, stop: Decimal, tp: Decimal | None) -> ProtectiveOrderReceipt:
        close_side = "SELL" if side.upper() in {"LONG", "BUY"} else "BUY"
        stop_raw = await adapter._request("POST", "/fapi/v1/order", {
            "symbol": symbol,
            "side": close_side,
            "type": "STOP_MARKET",
            "stopPrice": str(stop),
            "quantity": str(quantity),
            "reduceOnly": "true",
            "workingType": "MARK_PRICE",
            "priceProtect": "TRUE",
        })
        tp_raw: Mapping[str, Any] = {}
        if tp is not None:
            tp_raw = await adapter._request("POST", "/fapi/v1/order", {
                "symbol": symbol,
                "side": close_side,
                "type": "TAKE_PROFIT_MARKET",
                "stopPrice": str(tp),
                "quantity": str(quantity),
                "reduceOnly": "true",
                "workingType": "MARK_PRICE",
                "priceProtect": "TRUE",
            })
        return ProtectiveOrderReceipt("binance", symbol, str(stop_raw.get("orderId")) if stop_raw.get("orderId") is not None else None, str(tp_raw.get("orderId")) if tp_raw.get("orderId") is not None else None, stop, tp, quantity, {"stop": stop_raw, "take_profit": tp_raw})

    async def _bybit(self, adapter: BybitLinearAdapter, symbol: str, side: str, quantity: Decimal, stop: Decimal, tp: Decimal | None) -> ProtectiveOrderReceipt:
        payload: dict[str, Any] = {
            "category": "linear",
            "symbol": symbol,
            "tpslMode": "Full",
            "positionIdx": 0,
            "stopLoss": str(stop),
            "slTriggerBy": "MarkPrice",
        }
        if tp is not None:
            payload.update(takeProfit=str(tp), tpTriggerBy="MarkPrice")
        raw = await adapter._post("/v5/position/trading-stop", payload)
        # Bybit position trading-stop is position-bound; order ids are emitted asynchronously.
        return ProtectiveOrderReceipt("bybit", symbol, None, None, stop, tp, quantity, raw)

    async def _okx(self, adapter: OkxSwapAdapter, symbol: str, side: str, quantity: Decimal, stop: Decimal, tp: Decimal | None) -> ProtectiveOrderReceipt:
        close_side = "sell" if side.upper() in {"LONG", "BUY"} else "buy"
        attach: dict[str, Any] = {
            "instId": symbol,
            "tdMode": "isolated",
            "side": close_side,
            "ordType": "conditional",
            "sz": str(quantity),
            "slTriggerPx": str(stop),
            "slOrdPx": "-1",
            "slTriggerPxType": "mark",
            "reduceOnly": True,
        }
        if tp is not None:
            attach.update(tpTriggerPx=str(tp), tpOrdPx="-1", tpTriggerPxType="mark")
        raw = await adapter._post("/api/v5/trade/order-algo", attach)
        row = (raw.get("data") or [{}])[0]
        algo_id = str(row.get("algoId")) if row.get("algoId") is not None else None
        return ProtectiveOrderReceipt("okx", symbol, algo_id, algo_id if tp is not None else None, stop, tp, quantity, raw)


async def verify_full_stop_coverage(*, exchange: str, position_qty: Decimal, protected_qty: Decimal, stop_active: bool) -> None:
    if position_qty <= 0:
        return
    if not stop_active:
        raise PermissionError(f"{exchange}: live position has no confirmed active stop")
    if protected_qty + Decimal("0.00000001") < position_qty:
        raise PermissionError(f"{exchange}: protective stop covers {protected_qty} but position is {position_qty}")
