from __future__ import annotations

import asyncio
import time
from dataclasses import dataclass
from decimal import Decimal
from typing import Any, Literal

import httpx

from .execution import InstrumentRules

ExchangeName = Literal["binance", "bybit", "okx"]


@dataclass(frozen=True)
class InstrumentSnapshot:
    exchange: ExchangeName
    symbol: str
    rules: InstrumentRules
    contract_value: Decimal
    max_leverage: Decimal | None
    status: str
    observed_at_ms: int
    raw: dict[str, Any]


class InstrumentRegistry:
    """Caches exchange-native trading rules.

    Every order must be normalized against a fresh registry snapshot before it
    reaches an exchange adapter. This prevents invalid quantities/prices and
    protects VETO from silent rule changes at a venue.
    """

    def __init__(self, ttl_seconds: float = 300.0, timeout_seconds: float = 5.0):
        self.ttl_seconds = ttl_seconds
        self._client = httpx.AsyncClient(timeout=httpx.Timeout(timeout_seconds))
        self._cache: dict[tuple[ExchangeName, str], InstrumentSnapshot] = {}
        self._locks: dict[tuple[ExchangeName, str], asyncio.Lock] = {}

    async def close(self) -> None:
        await self._client.aclose()

    async def get(self, exchange: ExchangeName, symbol: str, *, force: bool = False) -> InstrumentSnapshot:
        key = (exchange, symbol)
        cached = self._cache.get(key)
        now_ms = int(time.time() * 1000)
        if not force and cached and now_ms - cached.observed_at_ms <= self.ttl_seconds * 1000:
            return cached
        lock = self._locks.setdefault(key, asyncio.Lock())
        async with lock:
            cached = self._cache.get(key)
            now_ms = int(time.time() * 1000)
            if not force and cached and now_ms - cached.observed_at_ms <= self.ttl_seconds * 1000:
                return cached
            if exchange == "binance":
                snapshot = await self._binance(symbol)
            elif exchange == "bybit":
                snapshot = await self._bybit(symbol)
            elif exchange == "okx":
                snapshot = await self._okx(symbol)
            else:
                raise ValueError(f"unsupported exchange: {exchange}")
            self._cache[key] = snapshot
            return snapshot

    async def _binance(self, symbol: str) -> InstrumentSnapshot:
        response = await self._client.get("https://fapi.binance.com/fapi/v1/exchangeInfo")
        response.raise_for_status(); raw = response.json()
        row = next((r for r in raw.get("symbols", []) if r.get("symbol") == symbol), None)
        if not row:
            raise LookupError(f"Binance instrument not found: {symbol}")
        filters = {f.get("filterType"): f for f in row.get("filters", [])}
        pf = filters.get("PRICE_FILTER", {}); lf = filters.get("LOT_SIZE", {}); nf = filters.get("MIN_NOTIONAL", {})
        rules = InstrumentRules(
            symbol=symbol,
            tick_size=Decimal(str(pf.get("tickSize", "0"))),
            step_size=Decimal(str(lf.get("stepSize", "0"))),
            min_qty=Decimal(str(lf.get("minQty", "0"))),
            min_notional=Decimal(str(nf.get("notional", "0"))),
        )
        return InstrumentSnapshot("binance", symbol, rules, Decimal("1"), None, str(row.get("status", "UNKNOWN")), int(time.time()*1000), row)

    async def _bybit(self, symbol: str) -> InstrumentSnapshot:
        response = await self._client.get("https://api.bybit.com/v5/market/instruments-info", params={"category":"linear","symbol":symbol})
        response.raise_for_status(); raw = response.json()
        if int(raw.get("retCode", 0)) != 0:
            raise RuntimeError(f"Bybit instruments error {raw.get('retCode')}: {raw.get('retMsg')}")
        rows = ((raw.get("result") or {}).get("list") or [])
        if not rows: raise LookupError(f"Bybit instrument not found: {symbol}")
        row = rows[0]; lot=row.get("lotSizeFilter") or {}; price=row.get("priceFilter") or {}; lev=row.get("leverageFilter") or {}
        rules = InstrumentRules(
            symbol=symbol,
            tick_size=Decimal(str(price.get("tickSize", "0"))),
            step_size=Decimal(str(lot.get("qtyStep", "0"))),
            min_qty=Decimal(str(lot.get("minOrderQty", "0"))),
            min_notional=Decimal(str(lot.get("minNotionalValue", "0"))),
        )
        max_lev = Decimal(str(lev.get("maxLeverage"))) if lev.get("maxLeverage") is not None else None
        return InstrumentSnapshot("bybit", symbol, rules, Decimal("1"), max_lev, str(row.get("status", "UNKNOWN")), int(time.time()*1000), row)

    async def _okx(self, symbol: str) -> InstrumentSnapshot:
        response = await self._client.get("https://www.okx.com/api/v5/public/instruments", params={"instType":"SWAP","instId":symbol})
        response.raise_for_status(); raw=response.json()
        if str(raw.get("code", "0")) != "0": raise RuntimeError(f"OKX instruments error {raw.get('code')}: {raw.get('msg')}")
        rows=raw.get("data") or []
        if not rows: raise LookupError(f"OKX instrument not found: {symbol}")
        row=rows[0]
        rules=InstrumentRules(
            symbol=symbol,
            tick_size=Decimal(str(row.get("tickSz", "0"))),
            step_size=Decimal(str(row.get("lotSz", "0"))),
            min_qty=Decimal(str(row.get("minSz", "0"))),
            min_notional=Decimal("0"),
        )
        ct_val=Decimal(str(row.get("ctVal", "1") or "1"))
        return InstrumentSnapshot("okx", symbol, rules, ct_val, None, str(row.get("state", "UNKNOWN")), int(time.time()*1000), row)


def validate_and_quantize(snapshot: InstrumentSnapshot, *, quantity: Decimal, price: Decimal | None, reference_price: Decimal) -> tuple[Decimal, Decimal | None]:
    if snapshot.status.lower() not in {"trading", "live"}:
        raise PermissionError(f"{snapshot.exchange}:{snapshot.symbol} is not tradable ({snapshot.status}).")
    qty = snapshot.rules.quantize_qty(quantity)
    px = snapshot.rules.quantize_price(price) if price is not None else None
    if qty < snapshot.rules.min_qty:
        raise ValueError(f"quantity {qty} below min qty {snapshot.rules.min_qty}")
    notional = qty * (px or reference_price) * snapshot.contract_value
    if snapshot.rules.min_notional > 0 and notional < snapshot.rules.min_notional:
        raise ValueError(f"notional {notional} below minimum {snapshot.rules.min_notional}")
    return qty, px
