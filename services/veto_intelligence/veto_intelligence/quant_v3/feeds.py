"""Optional read-only public REST polling. No caller-supplied URLs or credentials."""

import asyncio
import time

import httpx

from .exchange import HOUR, INTERVAL_MS, ExchangeAdapter, license_mode, number


def clock():
    return time.time_ns() // 1_000_000


async def poll(
    adapter: ExchangeAdapter,
    client: httpx.AsyncClient,
    *,
    now=clock,
    candles_only: bool = False,
    include_candles: bool = True,
):
    if license_mode() == "OFF":
        return [], ["LICENSE_OFF"]
    v, s = adapter.venue, adapter.symbol
    events, errors = [], []
    base = {
        "binance": "https://fapi.binance.com/fapi/v1/",
        "bybit": "https://api.bybit.com/v5/market/",
        "okx": "https://www.okx.com/api/v5/",
        "hyperliquid": "https://api.hyperliquid.xyz/info",
        "deribit": "https://www.deribit.com/api/v2/public/",
    }[v]

    async def fetch(path, **params):
        if v == "hyperliquid":
            response = await client.post(base, json={"type": path, **params})
        else:
            response = await client.get(base + path, params=params)
        response.raise_for_status()
        body = response.json()
        if v == "okx" and body["code"] != "0" or v == "bybit" and body["retCode"] != 0:
            raise ValueError("provider error")
        return body, now()

    async def candles():
        end = now()
        timeframe = adapter.native_timeframe
        interval = INTERVAL_MS[timeframe]
        minutes = str(interval // 60_000)
        limit = max(49 * INTERVAL_MS[adapter.timeframe] // interval, 24 * HOUR // interval + 2)
        if v == "binance":
            args = await fetch("klines", symbol=s, interval=timeframe, limit=limit)
        elif v == "bybit":
            args = await fetch("kline", category="linear", symbol=s, interval=minutes, limit=limit)
        elif v == "okx":
            args = await fetch("market/candles", instId=s, bar=timeframe.replace("h", "H"), limit=limit)
        elif v == "hyperliquid":
            args = await fetch(
                "candleSnapshot",
                req={"coin": s, "interval": timeframe, "startTime": end - limit * interval, "endTime": end},
            )
        else:
            args = await fetch(
                "get_tradingview_chart_data",
                instrument_name=s,
                resolution=minutes,
                start_timestamp=end - limit * interval,
                end_timestamp=end,
            )
        # A response crossing an interval boundary may contain a still-open bar.
        events.extend(row for row in adapter.candles(*args) if row.event_ms <= end)

    def add(kind, t, received, **fields):
        events.append(adapter.event(kind, t, received, fields))

    async def derivatives():
        if v == "binance":
            data, _ts = await fetch("premiumIndex", symbol=s)
            if data["symbol"] != s:
                raise ValueError("instrument")
            mark = number(data["markPrice"])
            oi, received = await fetch("openInterest", symbol=s)
            if oi["symbol"] != s or mark <= 0 or abs(data["time"] - oi["time"]) > 60000:
                raise ValueError("misaligned mark")
            add("oi", min(data["time"], oi["time"]), received, oi_quote=number(oi["openInterest"]) * mark)
            # Verify the last settlement interval instead of assuming 8h.
            history, received = await fetch("fundingRate", symbol=s, limit=2)
            a, b = history
            if a["symbol"] != s or b["symbol"] != s:
                raise ValueError("instrument")
            add(
                "funding",
                data["time"],
                received,
                rate=data["lastFundingRate"],
                interval_h=round((b["fundingTime"] - a["fundingTime"]) / HOUR, 3),
            )
        elif v == "bybit":
            data, received = await fetch("tickers", category="linear", symbol=s)
            r = data["result"]["list"][0]
            if r["symbol"] != s:
                raise ValueError("instrument")
            t = data["time"]
            add("oi", t, received, oi_quote=r["openInterestValue"])
            add(
                "book",
                t,
                received,
                bid=r["bid1Price"],
                ask=r["ask1Price"],
                bid_base=r["bid1Size"],
                ask_base=r["ask1Size"],
            )
            add("funding", t, received, rate=r["fundingRate"], interval_h=r["fundingIntervalHour"])
        elif v == "okx":
            data, received = await fetch("public/open-interest", instType="SWAP", instId=s)
            r = data["data"][0]
            if r["instId"] != s:
                raise ValueError("instrument")
            ticker, rt = await fetch("market/ticker", instId=s)
            tick = ticker["data"][0]
            if (
                tick["instId"] != s
                or abs(int(tick["ts"]) - int(r["ts"])) > 60000
                or number(tick["last"]) <= 0
            ):
                raise ValueError("misaligned ticker")
            add(
                "oi",
                min(int(tick["ts"]), int(r["ts"])),
                rt,
                oi_quote=number(r["oiCcy"]) * number(tick["last"]),
            )
            data, received = await fetch("public/funding-rate", instId=s)
            r = data["data"][0]
            if r["instId"] != s:
                raise ValueError("instrument")
            add(
                "funding",
                r["ts"],
                received,
                rate=r["fundingRate"],
                interval_h=(int(r["nextFundingTime"]) - int(r["fundingTime"])) / HOUR,
            )
        elif v == "hyperliquid":
            data, received = await fetch("metaAndAssetCtxs")
            meta, ctx = data
            r = next(c for m, c in zip(meta["universe"], ctx, strict=True) if m["name"] == s)
            # This endpoint omits provider time. Preserve observation time and flag it downstream.
            if number(r["markPx"]) <= 0:
                raise ValueError("mark")
            add("oi", received, received, oi_quote=number(r["openInterest"]) * number(r["markPx"]))
            add("funding", received, received, rate=r["funding"], interval_h=1)
        else:
            data, received = await fetch("ticker", instrument_name=s)
            r = data["result"]
            if r["instrument_name"] != s:
                raise ValueError("instrument")
            t = r["timestamp"]
            add("oi", t, received, oi_quote=r["open_interest"])
            add("funding", t, received, rate=r["funding_8h"], interval_h=8)
            add(
                "book",
                t,
                received,
                bid=r["best_bid_price"],
                ask=r["best_ask_price"],
                bid_base=number(r["best_bid_amount"]) / number(r["best_bid_price"]),
                ask_base=number(r["best_ask_amount"]) / number(r["best_ask_price"]),
            )

    async def book():
        if v == "binance":
            r, rt = await fetch("ticker/bookTicker", symbol=s)
            if r["symbol"] != s:
                raise ValueError("instrument")
            add(
                "book",
                r["time"],
                rt,
                bid=r["bidPrice"],
                ask=r["askPrice"],
                bid_base=r["bidQty"],
                ask_base=r["askQty"],
            )
        if v == "hyperliquid":
            r, rt = await fetch("l2Book", coin=s)
            if r["coin"] != s:
                raise ValueError("instrument")
            b, a = (level[0] for level in r["levels"])
            add("book", r["time"], rt, bid=b["px"], ask=a["px"], bid_base=b["sz"], ask_base=a["sz"])
        if v == "okx":
            instruments, _ = await fetch("public/instruments", instType="SWAP", instId=s)
            info = instruments["data"][0]
            if info["instId"] != s or info["ctValCcy"] != adapter.asset:
                raise ValueError("contract")
            scale = number(info["ctVal"])
            data, rt = await fetch("market/books", instId=s, sz=1)
            r = data["data"][0]
            b, a = r["bids"][0], r["asks"][0]
            add(
                "book",
                r["ts"],
                rt,
                bid=b[0],
                ask=a[0],
                bid_base=scale * number(b[1]),
                ask_base=scale * number(a[1]),
            )

    async def guarded(task):
        try:
            await task()
        except httpx.HTTPStatusError as exc:
            errors.append(f"{task.__name__}:HTTP_{exc.response.status_code}")
        except (
            httpx.HTTPError,
            ValueError,
            TypeError,
            LookupError,
            ArithmeticError,
            RuntimeError,
            AttributeError,
        ) as exc:
            errors.append(f"{task.__name__}:{type(exc).__name__}")

    tasks = (
        (candles,)
        if candles_only
        else ((candles, derivatives, book) if include_candles else (derivatives, book))
    )
    await asyncio.gather(*(guarded(task) for task in tasks))
    return sorted(events, key=lambda x: (x.event_ms, x.kind)), sorted(errors)
