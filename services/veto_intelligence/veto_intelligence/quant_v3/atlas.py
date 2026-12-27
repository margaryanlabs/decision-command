"""As-of market projection. Never build a USD price from a USDT observation."""

import itertools
from collections import defaultdict
from dataclasses import asdict
from datetime import UTC, datetime
from math import log, sqrt
from statistics import fmean, median, pstdev

from pydantic import Field

from ..regime import classify_regimes
from .exchange import (
    HOUR,
    INTERVAL_MS,
    KINDS,
    VENUES,
    Event,
    ExchangeAdapter,
    Strict,
    Timeframe,
    freshness,
    license_mode,
)


class Snapshot(Strict):
    timeframe: Timeframe = "1h"
    as_of_ms: int = Field(gt=0, le=4102444800000)
    assets: list[str] = Field(min_length=1, max_length=100)
    events: list[Event] = Field(max_length=50000)


def regime(bars, as_of, timeframe: Timeframe = "1h"):
    interval = INTERVAL_MS[timeframe]
    periods = 24 * HOUR // interval
    bars = bars[-(periods + 1) :]
    if len(bars) < periods + 1 or any(
        b.event_ms - a.event_ms != interval for a, b in itertools.pairwise(bars)
    ):
        return None
    prices = [b.values["close"] for b in bars]
    changes = [log(b / a) for a, b in itertools.pairwise(prices)]
    volatility = pstdev(changes)
    features = {
        "momentum": prices[-1] / prices[0] - 1,
        "trend_strength": abs(sum(changes)) / (sum(map(abs, changes)) or 1),
        "realized_volatility": volatility * sqrt(periods * 365),
    }
    history = [abs(x) for x in changes[:-1]]
    if pstdev(history) > 1e-12:
        features["volatility_shock_z"] = (abs(changes[-1]) - fmean(history)) / pstdev(history)
    snapshot = asdict(classify_regimes(features, observed_at=datetime.fromtimestamp(as_of / 1000, UTC)))
    snapshot["observed_at"] = snapshot["observed_at"].isoformat()
    supported = ("TREND", "RANGE_CHOP", "HIGH_VOLATILITY", "LOW_VOLATILITY")
    for key in ("probabilities", "evidence"):
        snapshot[key] = {k: snapshot[key][k] for k in supported}
    snapshot["primary"] = max(snapshot["probabilities"], key=snapshot["probabilities"].get)
    snapshot["features"] = features
    return snapshot


def stress(book):
    if not book:
        return None
    b = book.values
    mid = (b["ask"] + b["bid"]) / 2
    spread = (b["ask"] - b["bid"]) * 10000 / mid
    depth = min(b["bid"] * b["bid_base"], b["ask"] * b["ask_base"])
    # Price impact proxy at the top of book, not an execution prediction.
    return {
        "spread_bps": spread,
        "weak_depth_quote": depth,
        "spread_bps_per_10k_quote": spread * 10000 / depth,
    }


def project(request: Snapshot):
    return project_with_history(request)[0]


def project_with_history(request: Snapshot):
    """Compute the public projection and its eligible candle history in a single as-of pass."""
    mode = license_mode()
    history = {}
    cutoff = request.as_of_ms - (60000 if mode == "DELAYED" else 0)
    grouped = defaultdict(dict)
    assets = sorted(set(request.assets))
    if len(assets) != len(request.assets):
        raise ValueError("duplicate asset")
    for asset in assets:
        ExchangeAdapter("binance", asset)
    for event in request.events:
        if mode == "OFF" or event.received_ms > cutoff:
            continue
        if event.asset not in assets:
            raise ValueError("unknown asset")
        if event.kind == "candle" and (event.timeframe or "1h") != request.timeframe:
            raise ValueError("candle timeframe differs from snapshot")
        key = (event.asset, event.venue, event.kind)
        if event.canonical().instrument.asset != event.asset:
            raise ValueError("canonical asset mismatch")
        slot = (event.event_ms, event.source_id if event.kind == "liquidation" else "")
        old = grouped[key].get(slot)
        if old and old.received_ms == event.received_ms and old != event:
            raise ValueError("ambiguous revision")
        if old is None or old.received_ms < event.received_ms:
            grouped[key][slot] = event
    rows = []
    for asset in assets:
        for venue in VENUES:
            if venue == "deribit" and asset not in ("BTC", "ETH"):
                rows.append(
                    {"asset": asset, "venue": venue, "reason": "UNSUPPORTED", "status": "UNAVAILABLE"}
                )
                continue
            instrument = ExchangeAdapter(venue, asset).instrument
            channels = {}
            usable = {}
            bars = []
            for kind in KINDS:
                records = grouped[asset, venue, kind]
                if not records:
                    channels[kind] = {
                        "status": "UNAVAILABLE",
                        "reason": "LICENSE_OFF" if mode == "OFF" else "NO_OBSERVATION",
                    }
                    continue
                last = records[max(records)]
                status = freshness(kind, last.event_ms, request.as_of_ms, mode, request.timeframe)
                receipt_only = venue == "hyperliquid" and kind in ("oi", "funding")
                if receipt_only and status == "LIVE":
                    status = "DELAYED"
                channels[kind] = {
                    "status": status,
                    "event_ms": last.event_ms,
                    "received_ms": last.received_ms,
                    "source_id": last.source_id,
                    "clock": "receipt" if receipt_only else "provider",
                    "values": last.values if status != "STALE" else None,
                }
                if status in ("LIVE", "DELAYED"):
                    usable[kind] = last
                    if kind == "candle":
                        bars = [records[k] for k in sorted(records)]
                        history[asset, venue] = bars
            funding = usable.get("funding")
            oi = usable.get("oi")
            matrix = None
            if funding and oi and abs(funding.event_ms - oi.event_ms) <= 120000:
                matrix = {
                    "rate_8h_linear": funding.values["rate"] * 8 / funding.values["interval_h"],
                    "oi_quote": oi.values["oi_quote"],
                    "status": "LIVE"
                    if all(channels[k]["status"] == "LIVE" for k in ("oi", "funding"))
                    else "DELAYED",
                }
            rows.append(
                {
                    "asset": asset,
                    "venue": venue,
                    "quote": instrument.quote_currency,
                    "instrument": instrument.canonical_id,
                    "status": channels["candle"]["status"],
                    "channels": channels,
                    "regime": regime(bars, request.as_of_ms, request.timeframe),
                    "liquidity_stress": stress(usable.get("book")),
                    "funding_vs_oi": matrix,
                }
            )
    composites = []
    for asset in assets:
        for quote in ("USD", "USDT"):
            candidates = [
                r
                for r in rows
                if r["asset"] == asset and r.get("quote") == quote and r["status"] in ("LIVE", "DELAYED")
            ]
            latest = max((r["channels"]["candle"]["event_ms"] for r in candidates), default=None)
            aligned = [r for r in candidates if r["channels"]["candle"]["event_ms"] == latest]
            agg = {
                "asset": asset,
                "quote": quote,
                "venue": "AGG",
                "sources": [r["venue"] for r in aligned],
                "status": "UNAVAILABLE",
                "close": None,
                "event_ms": latest,
            }
            if len(aligned) >= 2:
                agg.update(
                    close=median(r["channels"]["candle"]["values"]["close"] for r in aligned),
                    status="LIVE" if all(r["status"] == "LIVE" for r in aligned) else "DELAYED",
                )
            composites.append(agg)
    breadth = []
    for quote in ("USD", "USDT"):
        current = [r for r in rows if r.get("quote") == quote and r.get("regime") and r["status"] == "LIVE"]
        moves = [
            median([r["regime"]["features"]["momentum"] for r in current if r["asset"] == asset])
            for asset in assets
            if any(r["asset"] == asset for r in current)
        ]
        breadth.append(
            {
                "quote": quote,
                "covered": len(moves),
                "requested": len(assets),
                "positive_fraction": fmean(x > 0 for x in moves) if moves else None,
                "median_return_24h": median(moves) if moves else None,
            }
        )
    return {
        "as_of_ms": request.as_of_ms,
        "timeframe": request.timeframe,
        "mode": mode,
        "markets": rows,
        "composites": composites,
        "breadth": breadth,
    }, history
