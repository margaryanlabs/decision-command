from __future__ import annotations

from datetime import datetime, timezone
from decimal import Decimal
from typing import Sequence

from .execution import BinanceUsdMAdapter, BybitLinearAdapter, OkxSwapAdapter
from .shadow_execution import BookLevel, BookSnapshot


def _d(v: object) -> Decimal:
    return Decimal(str(v))


class VenueShadowMarketProvider:
    """Read public venue truth for shadow execution without sending orders.

    Book snapshots use visible venue depth; price paths use recent public trades/klines.
    The provider deliberately fails closed on malformed/empty market data.
    """

    def __init__(self, adapter: object):
        self.adapter = adapter

    async def book(self, symbol: str) -> tuple[BookSnapshot, datetime]:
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
        limit = 120 if strategy_mode == "SCALP" else 300
        if isinstance(self.adapter, BinanceUsdMAdapter):
            r = await self.adapter.client.get(f"{self.adapter.base_url}/fapi/v1/trades", params={"symbol":symbol,"limit":min(limit,1000)})
            r.raise_for_status(); rows = r.json(); prices = [_d(x.get("price")) for x in rows if x.get("price")]
        elif isinstance(self.adapter, BybitLinearAdapter):
            r = await self.adapter.client.get(f"{self.adapter.base_url}/v5/market/recent-trade", params={"category":"linear","symbol":symbol,"limit":min(limit,1000)})
            r.raise_for_status(); rows = (r.json().get("result") or {}).get("list") or []; prices = [_d(x.get("price")) for x in reversed(rows) if x.get("price")]
        elif isinstance(self.adapter, OkxSwapAdapter):
            r = await self.adapter.client.get(f"{self.adapter.base_url}/api/v5/market/trades", params={"instId":symbol,"limit":min(limit,500)})
            r.raise_for_status(); rows = r.json().get("data") or []; prices = [_d(x.get("px")) for x in reversed(rows) if x.get("px")]
        else:
            raise TypeError(type(self.adapter).__name__)
        if not prices:
            raise RuntimeError(f"empty public price path for {symbol}")
        return prices
