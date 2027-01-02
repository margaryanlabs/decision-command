"""Operator-only historical OHLCV import; never produces prospective study receipts."""
import argparse
import asyncio
import json
import os

import httpx

from veto_intelligence.quant_v3.exchange import HOUR, ExchangeAdapter
from veto_intelligence.quant_v3.feeds import clock
from veto_intelligence.quant_v3.history import connect_history, require_internal
from veto_intelligence.quant_v3.recorder import persist

BARS = 300
# The continuous collector fetches 49 hourly closes. Leave its recent window alone.
COLLECTOR_WINDOW = 50
ASSETS = ("BTC", "ETH")
URL = "https://fapi.binance.com/fapi/v1/klines"


async def download(client, asset, latest, now=clock):
    adapter = ExchangeAdapter("binance", asset, "1h")
    r = await client.get(URL, params={
        "symbol": adapter.symbol, "interval": "1h", "limit": BARS,
        "startTime": latest - BARS * HOUR, "endTime": latest - 1,
    })
    r.raise_for_status()
    received = now()
    raw = r.json()
    if not isinstance(raw, list) or len(raw) != BARS or any(
        not isinstance(row, list) or len(row) != 12 for row in raw
    ):
        raise ValueError("incomplete venue window")
    rows = adapter.candles(raw, received)
    expected = set(range(latest - (BARS - 1) * HOUR, latest + 1, HOUR))
    if len(rows) != BARS or {e.event_ms for e in rows} != expected:
        raise ValueError("missing, duplicate or unexpected close")
    # The source ID explicitly identifies a new historical receipt. Its original
    # event time is preserved; ingestion time is the actual HTTP receipt.
    return [adapter.event("candle", e.event_ms, e.received_ms, e.values,
                          "backfill:" + e.source_id) for e in rows]


async def fill(store, client, *, apply=False, now=clock):
    require_internal()
    if os.getenv("EXECUTION_AUTHORIZED") != "false":
        raise PermissionError("observation only")
    latest = now() // HOUR * HOUR
    if latest <= BARS * HOUR:
        raise ValueError("invalid clock")
    plans = []
    for asset in ASSETS:
        rows = await download(client, asset, latest, now)
        adapter = ExchangeAdapter("binance", asset, "1h")
        prior = await store.read(adapter, now(), bars=BARS + 2)
        actual = {e.event_ms for e in prior if e.kind == "candle"}
        missing = [e for e in rows if e.event_ms not in actual]
        candidates = [e for e in missing if e.event_ms <= latest - COLLECTOR_WINDOW * HOUR]
        plans.append((asset, missing, candidates))
    reports = []
    # Validate both provider responses before any write. Only old missing candle
    # slots are eligible, with no funding, live panel, or shadow writes.
    for asset, missing, candidates in plans:
        written = 0
        if apply:
            adapter = ExchangeAdapter("binance", asset, "1h")
            prior = await store.read(adapter, now(), bars=BARS + 2)
            existing = {e.event_ms for e in prior if e.kind == "candle"}
            candidates = [e for e in candidates if e.event_ms not in existing]
            await persist(store, candidates)
            written = len(candidates)
        reports.append({
            "asset": asset, "venue": "binance", "timeframe": "1h",
            "window_close_ms": latest, "expected": BARS,
            "missing_before": len(missing), "eligible": len(candidates),
            "submitted": written, "mode": "APPLY" if apply else "DRY_RUN",
            "receipt_class": "HISTORICAL_BACKFILL", "execution_authorized": False,
        })
    return reports


async def run(apply):
    async with connect_history() as store, httpx.AsyncClient(
        timeout=12, follow_redirects=False
    ) as client:
        for row in await fill(store, client, apply=apply):
            print(json.dumps(row, allow_nan=False), flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--apply", action="store_true",
                        help="append only verified missing older candle receipts")
    args = parser.parse_args()
    try:
        asyncio.run(run(args.apply))
        return 0
    except Exception as exc:
        # Provider/ClickHouse errors can include credentials. Emit type/status only.
        print(json.dumps({"status": "UNAVAILABLE", "error": type(exc).__name__,
                          "http": getattr(getattr(exc, "response", None), "status_code", None),
                          "execution_authorized": False}))
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
