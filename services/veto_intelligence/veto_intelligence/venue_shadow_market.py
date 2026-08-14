from __future__ import annotations

import asyncio
from datetime import datetime, timezone
from decimal import Decimal
from typing import Sequence

from .execution import BinanceUsdMAdapter, BybitLinearAdapter, OkxSwapAdapter
from .shadow_execution import BookLevel, BookSnapshot


def _d(v: object) -> Decimal:
    return Decimal(str(v))


def _venue_symbol(adapter: object, symbol: str) -> str:
    """Map VETO canonical ids (e.g. BTC-USDT:perpetual) to venue symbols.

    Already-native symbols pass through. Unknown canonical shapes fail instead of guessing.
    """
    raw=symbol.upper().strip()
    if ":" not in raw:
        return raw
    pair, market = raw.split(":",1)
    parts=[x for x in pair.split("-") if x]
    if len(parts) != 2:
        raise ValueError(f"cannot map canonical instrument {symbol!r}")
    base, quote = parts
    if market not in {"PERPETUAL","FUTURE"}:
        raise ValueError(f"shadow futures provider refuses market type {market!r}")
    if isinstance(adapter,(BinanceUsdMAdapter,BybitLinearAdapter)):
        return f"{base}{quote}"
    if isinstance(adapter,OkxSwapAdapter):
        return f"{base}-{quote}-SWAP"
    raise TypeError(type(adapter).__name__)


class VenueShadowMarketProvider:
    """Read public venue truth for shadow execution without sending orders.

    Book snapshots use visible venue depth. Price paths are collected strictly after
    the shadow entry timestamp to prevent look-ahead/temporal leakage.
    """

    def __init__(self, adapter: object, *, sample_seconds: float = 1.0):
        self.adapter = adapter
        self.sample_seconds = max(0.25, sample_seconds)

    async def book(self, symbol: str) -> tuple[BookSnapshot, datetime]:
        symbol=_venue_symbol(self.adapter,symbol)
        if isinstance(self.adapter, BinanceUsdMAdapter):
            r = await self.adapter.client.get(f"{self.adapter.base_url}/fapi/v1/depth", params={"symbol": symbol, "limit": 100})
            r.raise_for_status(); raw = r.json()
            bids = tuple(BookLevel(_d(p), _d(q)) for p, q in raw.get("bids", []))
            asks = tuple(BookLevel(_d(p), _d(q)) for p, q in raw.get("asks", []))
        elif isinstance(self.adapter, BybitLinearAdapter):
            r = await self.adapter.client.get(f"{self.adapter.base_url}/v5/market/orderbook", params={"category":"linear","symbol":symbol,"limit":200})
            r.raise_for_status(); raw = r.json(); data = raw.get("result") or {}
            bids = tuple(BookLevel(_d(x[0]), _d(x[1])) for x in data.get("b", []))
            asks = tuple(BookLevel(_d(x[0]), _d(x[1])) for x in data.get("a", []))
        elif isinstance(self.adapter, OkxSwapAdapter):
            r = await self.adapter.client.get(f"{self.adapter.base_url}/api/v5/market/books", params={"instId":symbol,"sz":"100"})
            r.raise_for_status(); raw = r.json(); data = (raw.get("data") or [{}])[0]
            bids = tuple(BookLevel(_d(x[0]), _d(x[1])) for x in data.get("bids", []))
            asks = tuple(BookLevel(_d(x[0]), _d(x[1])) for x in data.get("asks", []))
        else:
            raise TypeError(type(self.adapter).__name__)
        if not bids or not asks:
            raise RuntimeError(f"empty public order book for {symbol}")
        return BookSnapshot(bids=bids, asks=asks), datetime.now(timezone.utc)

    async def price_path(self, symbol: str, started_at: datetime, strategy_mode: str) -> Sequence[Decimal]:
        symbol=_venue_symbol(self.adapter,symbol)
        horizon_seconds = 30 if strategy_mode == "SCALP" else 120
        deadline = asyncio.get_running_loop().time() + horizon_seconds
        seen: set[str] = set()
        path: list[tuple[int, Decimal]] = []
        started_ms = int(started_at.timestamp() * 1000)
        while asyncio.get_running_loop().time() < deadline:
            rows = await self._recent_trades(symbol)
            for trade_id, ts_ms, price in rows:
                if ts_ms < started_ms or trade_id in seen:
                    continue
                seen.add(trade_id)
                path.append((ts_ms, price))
            path.sort(key=lambda x: x[0])
            await asyncio.sleep(self.sample_seconds)
        prices = [price for _, price in path]
        if not prices:
            raise RuntimeError(f"no post-entry public trades observed for {symbol}")
        return prices

    async def _recent_trades(self, symbol: str) -> list[tuple[str, int, Decimal]]:
        if isinstance(self.adapter, BinanceUsdMAdapter):
            r = await self.adapter.client.get(f"{self.adapter.base_url}/fapi/v1/trades", params={"symbol":symbol,"limit":1000})
            r.raise_for_status(); rows = r.json()
            return [(str(x.get("id")), int(x.get("time") or 0), _d(x.get("price"))) for x in rows if x.get("price")]
        if isinstance(self.adapter, BybitLinearAdapter):
            r = await self.adapter.client.get(f"{self.adapter.base_url}/v5/market/recent-trade", params={"category":"linear","symbol":symbol,"limit":1000})
            r.raise_for_status(); rows = (r.json().get("result") or {}).get("list") or []
            return [(str(x.get("execId") or x.get("time")), int(x.get("time") or 0), _d(x.get("price"))) for x in rows if x.get("price")]
        if isinstance(self.adapter, OkxSwapAdapter):
            r = await self.adapter.client.get(f"{self.adapter.base_url}/api/v5/market/trades", params={"instId":symbol,"limit":500})
            r.raise_for_status(); rows = r.json().get("data") or []
            return [(str(x.get("tradeId") or x.get("ts")), int(x.get("ts") or 0), _d(x.get("px"))) for x in rows if x.get("px")]
        raise TypeError(type(self.adapter).__name__)
