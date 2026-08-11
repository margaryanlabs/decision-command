from __future__ import annotations

import asyncio
from dataclasses import dataclass
from statistics import median

import httpx


@dataclass(slots=True)
class VenueContext:
    venue: str
    symbol: str
    bid: float
    ask: float
    mark: float
    funding: float
    open_interest_usd: float

    @property
    def mid(self) -> float:
        if self.bid > 0 and self.ask > 0:
            return (self.bid + self.ask) / 2
        return self.mark

    @property
    def spread_bps(self) -> float:
        if self.bid <= 0 or self.ask <= 0 or self.mid <= 0:
            return 10_000.0
        return (self.ask - self.bid) / self.mid * 10_000

    @property
    def sane(self) -> bool:
        return self.mid > 0 and self.bid >= 0 and self.ask >= 0 and (self.bid == 0 or self.ask == 0 or self.bid < self.ask) and self.spread_bps <= 50


async def _json(client: httpx.AsyncClient, method: str, url: str, **kwargs):
    response = await client.request(method, url, timeout=5.0, **kwargs)
    response.raise_for_status()
    return response.json()


async def fetch_bybit(client: httpx.AsyncClient, symbol: str) -> VenueContext:
    market = f"{symbol}USDT"
    data = await _json(client, "GET", "https://api.bybit.com/v5/market/tickers", params={"category": "linear", "symbol": market})
    row = data["result"]["list"][0]
    return VenueContext("bybit", symbol, float(row["bid1Price"]), float(row["ask1Price"]), float(row["markPrice"]), float(row.get("fundingRate") or 0), float(row.get("openInterestValue") or 0))


async def fetch_binance(client: httpx.AsyncClient, symbol: str) -> VenueContext:
    market = f"{symbol}USDT"
    book, premium, oi = await asyncio.gather(
        _json(client, "GET", "https://fapi.binance.com/fapi/v1/ticker/bookTicker", params={"symbol": market}),
        _json(client, "GET", "https://fapi.binance.com/fapi/v1/premiumIndex", params={"symbol": market}),
        _json(client, "GET", "https://fapi.binance.com/fapi/v1/openInterest", params={"symbol": market}),
    )
    mark = float(premium["markPrice"])
    return VenueContext("binance", symbol, float(book["bidPrice"]), float(book["askPrice"]), mark, float(premium.get("lastFundingRate") or 0), float(oi["openInterest"]) * mark)


async def fetch_okx(client: httpx.AsyncClient, symbol: str) -> VenueContext:
    inst = f"{symbol}-USDT-SWAP"
    ticker, funding, oi = await asyncio.gather(
        _json(client, "GET", "https://www.okx.com/api/v5/market/ticker", params={"instId": inst}),
        _json(client, "GET", "https://www.okx.com/api/v5/public/funding-rate", params={"instId": inst}),
        _json(client, "GET", "https://www.okx.com/api/v5/public/open-interest", params={"instType": "SWAP", "instId": inst}),
    )
    row = ticker["data"][0]
    funding_row = funding["data"][0]
    oi_row = oi["data"][0]
    mark = float(row["last"])
    oi_usd = float(oi_row.get("oiUsd") or 0)
    return VenueContext("okx", symbol, float(row["bidPx"]), float(row["askPx"]), mark, float(funding_row.get("fundingRate") or 0), oi_usd)


async def fetch_hyperliquid(client: httpx.AsyncClient, symbol: str) -> VenueContext:
    data = await _json(client, "POST", "https://api.hyperliquid.xyz/info", json={"type": "metaAndAssetCtxs"})
    universe, ctxs = data
    names = [row["name"] for row in universe["universe"]]
    index = names.index(symbol)
    ctx = ctxs[index]
    mark = float(ctx.get("markPx") or ctx.get("midPx") or 0)
    mid = float(ctx.get("midPx") or mark)
    oi_usd = float(ctx.get("openInterest") or 0) * mark
    return VenueContext("hyperliquid", symbol, mid, mid, mark, float(ctx.get("funding") or 0), oi_usd)


FETCHERS = (fetch_bybit, fetch_binance, fetch_okx, fetch_hyperliquid)


async def fetch_all(symbol: str) -> list[VenueContext]:
    async with httpx.AsyncClient(headers={"User-Agent": "VETO-Intelligence/0.2"}) as client:
        results = await asyncio.gather(*(fetcher(client, symbol) for fetcher in FETCHERS), return_exceptions=True)
    return [x for x in results if isinstance(x, VenueContext) and x.mid > 0]


def integrity_filter(rows: list[VenueContext], *, max_deviation_bps: float = 30.0) -> tuple[list[VenueContext], list[VenueContext]]:
    sane = [x for x in rows if x.sane]
    rejected = [x for x in rows if not x.sane]
    if len(sane) < 3:
        return sane, rejected
    reference = median(x.mid for x in sane)
    healthy=[]
    for row in sane:
        deviation = abs(row.mid-reference)/reference*10_000 if reference else 10_000
        if deviation <= max_deviation_bps:
            healthy.append(row)
        else:
            rejected.append(row)
    return healthy, rejected


def consensus_metrics(rows: list[VenueContext]) -> dict[str, float]:
    healthy, rejected = integrity_filter(rows)
    if not healthy:
        return {"consensus_mid": 0.0, "venue_dislocation_bps": 0.0, "funding_mean": 0.0, "oi_total_usd": 0.0, "venue_count": 0.0, "raw_venue_count": float(len(rows)), "excluded_venue_count": float(len(rejected)), "feed_integrity_score": 0.0}
    mids = [x.mid for x in healthy]
    reference = median(mids)
    dislocation = max(abs(x.mid - reference) / reference * 10_000 for x in healthy) if reference else 0.0
    raw_count=max(1,len(rows)); integrity_score=max(0.0,100.0-len(rejected)/raw_count*100.0)
    return {
        "consensus_mid": reference,
        "venue_dislocation_bps": dislocation,
        "funding_mean": sum(x.funding for x in healthy) / len(healthy),
        "oi_total_usd": sum(x.open_interest_usd for x in healthy),
        "venue_count": float(len(healthy)),
        "raw_venue_count": float(len(rows)),
        "excluded_venue_count": float(len(rejected)),
        "feed_integrity_score": integrity_score,
    }
