"""On-demand, bounded, future-only public Binance OHLCV acquisition.

NOT a daemon or a scheduled execution, no private API keys, no trading or
automatic publication. A future period is selected ONLY by a previously
locked scientific plan; endpoints and all timestamps are hard-bound.
"""
from __future__ import annotations

import csv
import hashlib
import json
import math
from pathlib import Path
import time
import urllib.parse
import urllib.request

from .engine import Bar, read_bars
from .prospective import BAR_MS, _hash_ok, _now, _sealed


def collect_future_bars(home: Path, *, plan_id: str,
                        allow_public_network: bool = False,
                        now_ms: int | None = None, fetcher=None) -> dict:
    if not allow_public_network:
        raise ValueError("Explicit public future-market HTTP permission required")
    if not _hash_ok(plan_id):
        raise ValueError("Future market collection requires a frozen SHA256 plan")
    plan = _sealed(home / "preregistrations" / (plan_id + ".json"))
    now = _now(now_ms)
    first = plan["trainingLastOpenMs"] + BAR_MS
    last = plan["holdoutStartOpenMs"] + plan["holdoutObservationBars"] * BAR_MS
    last_close = last + BAR_MS
    # A small post-close settling margin avoids incomplete active candles.
    if now < last_close + 5_000:
        raise ValueError("Future label candle has not fully closed yet")
    expected = (last - first) // BAR_MS + 1
    if not 98 <= expected <= 400:
        raise ValueError("Abnormal future collection window exceeds bounded protocol")
    if plan["venue"] != "BINANCE_USDM" or plan["symbol"] not in ("BTCUSDT", "ETHUSDT", "SOLUSDT"):
        raise ValueError("Unapproved public market venue or symbol")
    params = urllib.parse.urlencode({
        "symbol": plan["symbol"], "interval": "15m",
        "startTime": first, "endTime": last + BAR_MS - 1, "limit": expected,
    })
    source = "https://fapi.binance.com/fapi/v1/klines"
    url = source + "?" + params
    if fetcher is None:
        def fetcher(request_url: str):
            request = urllib.request.Request(
                request_url,
                headers={"User-Agent": "MargaryanLabs-Prospective-E1a/1.2"},
            )
            with urllib.request.urlopen(request, timeout=25) as response:
                payload = response.read(2_000_001)
            if len(payload) > 2_000_000:
                raise ValueError("Future market API response too large")
            return json.loads(payload)
    raw = fetcher(url)
    if not isinstance(raw, list) or len(raw) != expected:
        raise ValueError("Future source has gaps, extra bars or unavailable labels")
    candles = []
    for i, entry in enumerate(raw):
        if not isinstance(entry, list) or len(entry) < 11:
            raise ValueError("Malformed future market observation")
        open_ms = int(entry[0])
        if open_ms != first + i * BAR_MS or int(entry[6]) != open_ms + BAR_MS - 1:
            raise ValueError("Future bar timestamp differs from preregistration")
        fields = [float(entry[k]) for k in (1, 2, 3, 4, 5, 9)]
        o, h, l, c, volume, taker = fields
        if (not all(math.isfinite(x) for x in fields) or
                min(o, h, l, c, volume) <= 0 or
                not l <= min(o, c) <= max(o, c) <= h or
                not 0 <= taker <= volume * (1 + 1e-9) or
                int(entry[6]) >= now):
            raise ValueError("Invalid/unclosed future scientific source candle")
        candles.append(Bar(open_ms, o, h, l, c, volume, taker))

    home.mkdir(parents=True, exist_ok=True)
    target = home / ("prospective_future_" + plan_id + ".csv")
    if target.is_symlink():
        raise ValueError("Future market source output may not be a symlink")
    temporary = home / ("." + plan_id + ".future.tmp")
    if temporary.exists() or temporary.is_symlink():
        raise ValueError("Refuse to overwrite an unverified future source temporary file")
    try:
        with temporary.open("x", newline="", encoding="utf-8") as handle:
            writer = csv.writer(handle)
            writer.writerow(Bar.__dataclass_fields__)
            for candle in candles:
                writer.writerow([getattr(candle, name) for name in Bar.__dataclass_fields__])
        validated, csv_sha = read_bars(temporary, min_bars=2)
        if len(validated) != expected or validated[0].open_ms != first or validated[-1].open_ms != last:
            raise ValueError("Collected future source failed independent continuity check")
        if target.exists():
            if hashlib.sha256(target.read_bytes()).hexdigest() != csv_sha:
                raise ValueError("Earlier future source differs; no post hoc reselection")
        else:
            temporary.replace(target)
    finally:
        temporary.unlink(missing_ok=True)
    return {
        "status": "PUBLIC_CLOSED_FUTURE_BARS_ACQUIRED_RESEARCH_ONLY",
        "planSha256": plan_id,
        "symbol": plan["symbol"],
        "sourceSha256": csv_sha,
        "observedBars": expected,
        "lastRequiredCloseMs": last_close,
        "path": str(target),
        "source": source,
        "sourceAuthenticatedIndependently": False,
        "hypothesisWasNotRefitted": True,
        "evaluated": False,
        "published": False,
        "productionAdmission": "BLOCKED",
    }
