from __future__ import annotations

import asyncio
from dataclasses import dataclass
from statistics import median

import httpx


@dataclass(slots=True)
class VenueHealth:
    status: str = "HEALTHY"
    score: float = 100.0
    bad_streak: int = 0
    good_streak: int = 0
    failures: int = 0
    quarantines: int = 0
    reason: str = ""


class VenueHealthRegistry:
    def __init__(self, *, quarantine_after: int = 2, recover_after: int = 3):
        self.quarantine_after = max(1, quarantine_after)
        self.recover_after = max(1, recover_after)
        self._rows: dict[tuple[str, str], VenueHealth] = {}

    def state(self, venue: str, symbol: str) -> VenueHealth:
        return self._rows.setdefault((venue, symbol), VenueHealth())

    def forget(self, venue: str, symbol: str) -> None:
        """Remove a provider/symbol pair that is not actually supported.

        Unsupported instruments are a capability fact, not a market-health failure.
        Keeping an old quarantine around would make a missing market look like a bad
        market and can create false hard VETOs after restarts.
        """
        self._rows.pop((venue, symbol), None)

    def mark_access_restricted(self, venue: str, symbol: str, *, http_status: int) -> VenueHealth:
        """Distinguish provider access denial from bad / outlier market prices.

        HTTP 403/451 means there is no usable quote, not that a quote failed
        price-consensus validation. Do not increase price-integrity failures.
        These providers stay ineligible until several successful fetches.
        """
        if http_status not in (403, 451):
            raise ValueError("access restriction requires HTTP 403 or 451")
        state = self.state(venue, symbol)
        state.status = "ACCESS_RESTRICTED"
        state.score = 0.0
        state.good_streak = 0
        state.bad_streak = 0
        state.reason = f"provider access restricted: HTTP {http_status}"
        return state

    def observe(self, venue: str, symbol: str, *, healthy: bool, reason: str = "") -> VenueHealth:
        state = self.state(venue, symbol)
        if healthy:
            state.good_streak += 1
            state.bad_streak = 0
            if state.status in {"QUARANTINED", "ACCESS_RESTRICTED"} and state.good_streak >= self.recover_after:
                state.status = "HEALTHY"
                state.reason = ""
                state.score = 100.0
            elif state.status == "QUARANTINED":
                state.score = min(70.0, 35.0 + state.good_streak * 10.0)
            elif state.status == "ACCESS_RESTRICTED":
                # A restored connection needs a short healthy streak before
                # its data is admitted into the market reference cohort.
                state.score = 0.0
            else:
                state.score = min(100.0, state.score + 10.0)
                state.reason = ""
        else:
            state.failures += 1
            state.bad_streak += 1
            state.good_streak = 0
            state.reason = reason or "venue integrity failure"
            state.score = max(0.0, state.score - 35.0)
            if state.bad_streak >= self.quarantine_after and state.status != "QUARANTINED":
                state.status = "QUARANTINED"
                state.quarantines += 1
                state.score = min(state.score, 30.0)
        return state


VENUE_HEALTH = VenueHealthRegistry()


@dataclass(slots=True)
class VenueContext:
    venue: str
    symbol: str
    bid: float
    ask: float
    mark: float
    funding: float
    open_interest_usd: float
    health_status: str = "HEALTHY"
    health_score: float = 100.0
    health_reason: str = ""
    market_type: str = "perpetual"
    index_price: float = 0.0
    volume_24h_usd: float = 0.0
    open_interest_native: float = 0.0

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
        return (
            self.mid > 0
            and self.bid >= 0
            and self.ask >= 0
            and (self.bid == 0 or self.ask == 0 or self.bid < self.ask)
            and self.spread_bps <= 50
        )


class UnsupportedVenueSymbol(Exception):
    """Raised when a venue does not list the requested instrument."""


async def _json(client: httpx.AsyncClient, method: str, url: str, **kwargs):
    response = await client.request(method, url, timeout=5.0, **kwargs)
    response.raise_for_status()
    return response.json()


async def fetch_bybit(client: httpx.AsyncClient, symbol: str) -> VenueContext:
    market = f"{symbol}USDT"
    data = await _json(
        client,
        "GET",
        "https://api.bybit.com/v5/market/tickers",
        params={"category": "linear", "symbol": market},
    )
    row = data["result"]["list"][0]
    return VenueContext(
        "bybit",
        symbol,
        float(row["bid1Price"]),
        float(row["ask1Price"]),
        float(row["markPrice"]),
        float(row.get("fundingRate") or 0),
        float(row.get("openInterestValue") or 0),
    )


async def fetch_binance(client: httpx.AsyncClient, symbol: str) -> VenueContext:
    market = f"{symbol}USDT"
    book, premium, oi = await asyncio.gather(
        _json(
            client,
            "GET",
            "https://fapi.binance.com/fapi/v1/ticker/bookTicker",
            params={"symbol": market},
        ),
        _json(
            client,
            "GET",
            "https://fapi.binance.com/fapi/v1/premiumIndex",
            params={"symbol": market},
        ),
        _json(
            client,
            "GET",
            "https://fapi.binance.com/fapi/v1/openInterest",
            params={"symbol": market},
        ),
    )
    mark = float(premium["markPrice"])
    return VenueContext(
        "binance",
        symbol,
        float(book["bidPrice"]),
        float(book["askPrice"]),
        mark,
        float(premium.get("lastFundingRate") or 0),
        float(oi["openInterest"]) * mark,
    )


async def fetch_okx(client: httpx.AsyncClient, symbol: str) -> VenueContext:
    inst = f"{symbol}-USDT-SWAP"
    ticker, funding, oi = await asyncio.gather(
        _json(
            client,
            "GET",
            "https://www.okx.com/api/v5/market/ticker",
            params={"instId": inst},
        ),
        _json(
            client,
            "GET",
            "https://www.okx.com/api/v5/public/funding-rate",
            params={"instId": inst},
        ),
        _json(
            client,
            "GET",
            "https://www.okx.com/api/v5/public/open-interest",
            params={"instType": "SWAP", "instId": inst},
        ),
    )
    row = ticker["data"][0]
    funding_row = funding["data"][0]
    oi_row = oi["data"][0]
    mark = float(row["last"])
    oi_usd = float(oi_row.get("oiUsd") or 0)
    return VenueContext(
        "okx",
        symbol,
        float(row["bidPx"]),
        float(row["askPx"]),
        mark,
        float(funding_row.get("fundingRate") or 0),
        oi_usd,
    )


async def fetch_hyperliquid(client: httpx.AsyncClient, symbol: str) -> VenueContext:
    # metaAndAssetCtxs carries derivatives context but no executable top of book.
    # l2Book is the canonical public source for best bid/ask. Using mid as both
    # bid and ask makes every otherwise-valid Hyperliquid row look crossed.
    data, book = await asyncio.gather(
        _json(
            client,
            "POST",
            "https://api.hyperliquid.xyz/info",
            json={"type": "metaAndAssetCtxs"},
        ),
        _json(
            client,
            "POST",
            "https://api.hyperliquid.xyz/info",
            json={"type": "l2Book", "coin": symbol},
        ),
    )
    universe, ctxs = data
    names = [row["name"] for row in universe["universe"]]
    try:
        index = names.index(symbol)
    except ValueError as exc:
        raise UnsupportedVenueSymbol(f"hyperliquid does not list {symbol}") from exc
    ctx = ctxs[index]
    mark = float(ctx.get("markPx") or ctx.get("midPx") or 0)
    levels = book.get("levels") or [[], []]
    bids = levels[0] if len(levels) > 0 else []
    asks = levels[1] if len(levels) > 1 else []
    if not bids or not asks:
        return VenueContext(
            "hyperliquid",
            symbol,
            0.0,
            0.0,
            mark,
            float(ctx.get("funding") or 0),
            float(ctx.get("openInterest") or 0) * mark,
        )
    bid = float(bids[0]["px"])
    ask = float(asks[0]["px"])
    oi_usd = float(ctx.get("openInterest") or 0) * mark
    return VenueContext(
        "hyperliquid",
        symbol,
        bid,
        ask,
        mark,
        float(ctx.get("funding") or 0),
        oi_usd,
    )


async def fetch_coinbase(client: httpx.AsyncClient, symbol: str) -> VenueContext:
    product = f"{symbol}-USD"
    ticker, stats = await asyncio.gather(
        _json(client, "GET", f"https://api.exchange.coinbase.com/products/{product}/ticker"),
        _json(client, "GET", f"https://api.exchange.coinbase.com/products/{product}/stats"),
    )
    price = float(ticker["price"])
    volume = float(stats.get("volume") or 0) * price
    return VenueContext(
        "coinbase",
        symbol,
        float(ticker["bid"]),
        float(ticker["ask"]),
        price,
        0.0,
        0.0,
        market_type="spot",
        index_price=price,
        volume_24h_usd=volume,
    )


_DERIBIT_PERPETUALS: frozenset[str] | None = None
_DERIBIT_PERPETUALS_AT = 0.0
_DERIBIT_CAPABILITY_TTL_SECONDS = 300.0
_DERIBIT_CAPABILITY_LOCK = asyncio.Lock()


async def _deribit_perpetual_instruments(client: httpx.AsyncClient) -> frozenset[str]:
    """Return the live Deribit perpetual universe, cached to protect rate limits."""
    global _DERIBIT_PERPETUALS, _DERIBIT_PERPETUALS_AT

    now = asyncio.get_running_loop().time()
    if (
        _DERIBIT_PERPETUALS is not None
        and now - _DERIBIT_PERPETUALS_AT < _DERIBIT_CAPABILITY_TTL_SECONDS
    ):
        return _DERIBIT_PERPETUALS

    async with _DERIBIT_CAPABILITY_LOCK:
        now = asyncio.get_running_loop().time()
        if (
            _DERIBIT_PERPETUALS is not None
            and now - _DERIBIT_PERPETUALS_AT < _DERIBIT_CAPABILITY_TTL_SECONDS
        ):
            return _DERIBIT_PERPETUALS

        payload = await _json(
            client,
            "GET",
            "https://www.deribit.com/api/v2/public/get_instruments",
            params={"currency": "any", "kind": "future", "expired": "false"},
        )
        instruments = frozenset(
            str(row.get("instrument_name") or "")
            for row in payload.get("result", [])
            if row.get("is_active", True)
            and (
                str(row.get("settlement_period") or "").lower() == "perpetual"
                or str(row.get("instrument_name") or "").endswith("-PERPETUAL")
            )
        )
        _DERIBIT_PERPETUALS = instruments
        _DERIBIT_PERPETUALS_AT = now
        return instruments


async def fetch_deribit(client: httpx.AsyncClient, symbol: str) -> VenueContext:
    instrument = f"{symbol}-PERPETUAL"
    instruments = await _deribit_perpetual_instruments(client)
    if instrument not in instruments:
        raise UnsupportedVenueSymbol(f"deribit does not list {instrument}")

    data = await _json(
        client,
        "GET",
        "https://www.deribit.com/api/v2/public/ticker",
        params={"instrument_name": instrument},
    )
    row = data["result"]
    mark = float(row.get("mark_price") or 0)
    # Deribit OI is contract-native and its USD conversion depends on instrument
    # metadata. Keep it outside cross-venue USD OI until that metadata is joined.
    return VenueContext(
        "deribit",
        symbol,
        float(row.get("best_bid_price") or mark),
        float(row.get("best_ask_price") or mark),
        mark,
        float(row.get("funding_8h") or row.get("current_funding") or 0),
        0.0,
        market_type="perpetual",
        index_price=float(row.get("index_price") or 0),
        open_interest_native=float(row.get("open_interest") or 0),
    )


FETCHERS = (
    fetch_bybit,
    fetch_binance,
    fetch_okx,
    fetch_hyperliquid,
    fetch_coinbase,
    fetch_deribit,
)


def _raw_outliers(rows: list[VenueContext], *, max_deviation_bps: float = 30.0) -> set[str]:
    sane = [row for row in rows if row.sane]
    if len(sane) < 3:
        return set()
    reference = median(row.mid for row in sane)
    return {
        row.venue
        for row in sane
        if reference and abs(row.mid - reference) / reference * 10_000 > max_deviation_bps
    }


def _failure_reason(result: Exception) -> str:
    if isinstance(result, httpx.HTTPStatusError):
        return f"fetch failure: HTTP {result.response.status_code}"
    return f"fetch failure: {type(result).__name__}"


async def fetch_all(symbol: str) -> list[VenueContext]:
    async with httpx.AsyncClient(headers={"User-Agent": "VETO-Intelligence/0.3"}) as client:
        results = await asyncio.gather(
            *(fetcher(client, symbol) for fetcher in FETCHERS),
            return_exceptions=True,
        )

    rows = [x for x in results if isinstance(x, VenueContext) and x.mid > 0]
    outliers = _raw_outliers(rows)

    for fetcher, result in zip(FETCHERS, results):
        venue = fetcher.__name__.removeprefix("fetch_")
        if isinstance(result, UnsupportedVenueSymbol):
            # Capability absence is not a market integrity incident.
            VENUE_HEALTH.forget(venue, symbol)
            continue
        if isinstance(result, httpx.HTTPStatusError) and result.response.status_code in (403, 451):
            VENUE_HEALTH.mark_access_restricted(
                venue, symbol, http_status=result.response.status_code,
            )
            continue
        if isinstance(result, Exception):
            VENUE_HEALTH.observe(
                venue,
                symbol,
                healthy=False,
                reason=_failure_reason(result),
            )
            continue
        if not isinstance(result, VenueContext):
            VENUE_HEALTH.observe(
                venue,
                symbol,
                healthy=False,
                reason="invalid venue payload",
            )
            continue

        reason = ""
        healthy = result.sane and result.venue not in outliers
        if not result.sane:
            reason = "crossed, invalid or excessively wide quote"
        elif result.venue in outliers:
            reason = "repeated price-consensus outlier"

        state = VENUE_HEALTH.observe(
            result.venue,
            symbol,
            healthy=healthy,
            reason=reason,
        )
        result.health_status = state.status
        result.health_score = state.score
        result.health_reason = state.reason

    return rows


def integrity_filter(
    rows: list[VenueContext],
    *,
    max_deviation_bps: float = 30.0,
) -> tuple[list[VenueContext], list[VenueContext]]:
    restricted = {"QUARANTINED", "ACCESS_RESTRICTED"}
    sane = [x for x in rows if x.sane and x.health_status not in restricted]
    rejected = [x for x in rows if not x.sane or x.health_status in restricted]
    if len(sane) < 3:
        return sane, rejected
    reference = median(x.mid for x in sane)
    healthy = []
    for row in sane:
        deviation = abs(row.mid - reference) / reference * 10_000 if reference else 10_000
        if deviation <= max_deviation_bps:
            healthy.append(row)
        else:
            rejected.append(row)
    return healthy, rejected


def consensus_metrics(rows: list[VenueContext]) -> dict[str, float]:
    healthy, rejected = integrity_filter(rows)
    if not healthy:
        return {
            "consensus_mid": 0.0,
            "venue_dislocation_bps": 0.0,
            "funding_mean": 0.0,
            "oi_total_usd": 0.0,
            "venue_count": 0.0,
            "raw_venue_count": float(len(rows)),
            "excluded_venue_count": float(len(rejected)),
            "feed_integrity_score": 0.0,
            "venue_health_score": 0.0,
        }
    mids = [x.mid for x in healthy]
    reference = median(mids)
    dislocation = (
        max(abs(x.mid - reference) / reference * 10_000 for x in healthy)
        if reference
        else 0.0
    )
    raw_count = max(1, len(rows))
    integrity_score = max(0.0, 100.0 - len(rejected) / raw_count * 100.0)
    venue_health_score = sum(row.health_score for row in rows) / len(rows) if rows else 0.0
    derivatives = [row for row in healthy if row.market_type in {"perpetual", "future"}]
    spots = [row for row in healthy if row.market_type == "spot"]
    derivative_mid = median(row.mid for row in derivatives) if derivatives else 0.0
    spot_mid = median(row.mid for row in spots) if spots else 0.0
    spot_perp_divergence = (
        (derivative_mid - spot_mid) / spot_mid * 10_000
        if derivative_mid > 0 and spot_mid > 0
        else 0.0
    )
    funding_values = [row.funding for row in derivatives]
    return {
        "consensus_mid": reference,
        "venue_dislocation_bps": dislocation,
        "funding_mean": sum(funding_values) / len(funding_values) if funding_values else 0.0,
        "funding_dispersion_bps": (
            (max(funding_values) - min(funding_values)) * 10_000
            if len(funding_values) >= 2
            else 0.0
        ),
        "oi_total_usd": sum(x.open_interest_usd for x in derivatives),
        "spot_perp_divergence_bps": spot_perp_divergence,
        "spot_venue_count": float(len(spots)),
        "derivative_venue_count": float(len(derivatives)),
        "venue_count": float(len(healthy)),
        "raw_venue_count": float(len(rows)),
        "excluded_venue_count": float(len(rejected)),
        "feed_integrity_score": integrity_score,
        "venue_health_score": venue_health_score,
    }
