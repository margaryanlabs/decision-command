"""Public hourly observations for the fixed post-TON Sleeve 2 cohort."""

import asyncio

from ..exchange import HOUR, ExchangeAdapter, Strict, number
from ..feeds import clock
from ..history import require_internal
from .archive import WARMUP, native
from .panel import CARRY, UNIVERSE, Funding, Hour, MarketInputs, Quote, cadence

ASSETS = tuple(a for a in UNIVERSE if a != "TON")
FUTURES = "https://fapi.binance.com/fapi/v1/"
SPOT = "https://api.binance.com/api/v3/klines"
DVOL = "https://www.deribit.com/api/v2/public/get_volatility_index_data"


async def download(client, end, count, now=clock):
    require_internal()
    if end % HOUR or end > now() or count not in (1, WARMUP):
        raise ValueError("invalid capture boundary")
    start = end - count * HOUR
    slots = asyncio.Semaphore(6)
    restricted = None

    async def get(stream, url, **params):
        nonlocal restricted
        async with slots:
            if restricted is not None:
                return None
            sent = now()
            if url == FUTURES + "fundingRate":
                params["endTime"] = min(end + HOUR - 1, sent)
            res = await client.get(url, params=params)
            received = now()
            if res.status_code in (403, 418, 429, 451):
                restricted = res
                return None
            res.raise_for_status()
            return stream, (sent, received, res.json())

    jobs = []
    for a in ASSETS:
        p = {"symbol": native(a), "interval": "1h", "startTime": start, "endTime": end - 1, "limit": count}
        jobs.append(get("perp/" + a, FUTURES + "klines", **p))
        if a in CARRY:
            jobs.append(get("spot/" + a, SPOT, **p))
        jobs.append(
            get("funding/" + a, FUTURES + "fundingRate", symbol=native(a), startTime=start + HOUR, limit=1000)
        )
    for a in ("BTC", "ETH"):
        jobs.append(
            get("dvol/" + a, DVOL, currency=a, start_timestamp=start, end_timestamp=end - 1, resolution=3600)
        )
    results = await asyncio.gather(*jobs, return_exceptions=True)
    if restricted is not None:
        restricted.raise_for_status()
    for result in results:
        if isinstance(result, BaseException):
            raise result
    return dict(results)


class Timing(Strict):
    requested_ms: int
    received_ms: int


class Capture(Strict):
    row: MarketInputs
    clocks: dict[str, Timing]

    def checked(self, *, seed):
        expected = {k + "/" + a for k in ("perp", "funding") for a in ASSETS}
        expected.update("spot/" + a for a in CARRY)
        expected.update(("dvol/BTC", "dvol/ETH"))
        h = self.row
        if set(self.clocks) != expected or set(h.quotes) != set(ASSETS) or not (h.btc_dvol and h.eth_dvol):
            raise ValueError("incomplete coverage")
        if h.available != max(t.received_ms for t in self.clocks.values()) or any(
            not h.end <= t.requested_ms <= t.received_ms for t in self.clocks.values()
        ):
            raise ValueError("invalid receipt clocks")
        for a, q in h.quotes.items():
            if (h.end // HOUR % cadence(a) == 0) != bool(q.settlement):
                raise ValueError("settlement gap or schedule change")
            if q.settlement and q.settlement.ts > self.clocks["funding/" + a].received_ms:
                raise ValueError("future settlement")
        return h if seed else Hour.model_validate(h.model_dump())


def decode_batch(data, end, count):
    """Validate the entire response set before any hour is admitted."""
    times = list(range(end - (count - 1) * HOUR, end + 1, HOUR))
    clocks = {k: Timing(requested_ms=s, received_ms=r) for k, (s, r, _) in data.items()}
    available = max(c.received_ms for c in clocks.values())
    if count not in (1, WARMUP) or min(c.requested_ms for c in clocks.values()) < end:
        raise ValueError("invalid capture interval")
    events, quotes, volatility = [], {t: {} for t in times}, {}
    for a in ASSETS:
        adapter = ExchangeAdapter("binance", native(a)[:-4], "1h")
        for channel in ("perp", "spot") if a in CARRY else ("perp",):
            _, received, bars = data[channel + "/" + a]
            decoded = adapter.candles(bars, received)
            if len(bars) != count or [e.event_ms for e in decoded] != times:
                raise ValueError("missing, duplicate or partial candle")
            if channel == "perp":
                events.extend(decoded)
                perp = decoded
                volume = [number(b[7]) for b in bars]
            else:
                spot = decoded
        _, received, entries = data["funding/" + a]
        paid = {}
        for entry in entries:
            ts = entry["fundingTime"]
            t = ts // HOUR * HOUR
            if t not in quotes or t in paid or entry["symbol"] != native(a) or ts > received:
                raise ValueError("invalid settlement")
            paid[t] = Funding(ts=ts, rate=number(entry["fundingRate"]), mark=number(entry["markPrice"]))
        for i, t in enumerate(times):
            quotes[t][a] = Quote(
                close=perp[i].values["close"],
                volume=volume[i],
                spot=spot[i].values["close"] if a in CARRY else None,
                settlement=paid.get(t),
            )
    for a in ("BTC", "ETH"):
        bars = data["dvol/" + a][2]["result"]["data"]
        if [b[0] + HOUR for b in bars] != times:
            raise ValueError("DVOL incomplete")
        volatility[a] = [number(b[4]) for b in bars]
    captures = []
    for i, t in enumerate(times):
        h = MarketInputs(
            end=t,
            available=available,
            quotes=quotes[t],
            btc_dvol=volatility["BTC"][i],
            eth_dvol=volatility["ETH"][i],
        )
        capture = Capture(row=h, clocks=clocks)
        capture.checked(seed=count == WARMUP)
        captures.append(capture)
    return events, captures
