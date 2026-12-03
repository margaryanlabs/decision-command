"""Source-bound, rule-based market brief pilot. No LLM or execution authority."""
from __future__ import annotations

import argparse
import json
import math
import os
import re
from decimal import Decimal
from statistics import mean, stdev
from time import time, monotonic

import httpx

from .market import canonical, close_return_pct, digest, normalize_klines
from .objects import configured_objects

SYMBOLS = ("BTCUSDT", "ETHUSDT", "SOLUSDT")
URL = "https://api.binance.us/api/v3/klines"
SOURCE = "binance_us_spot_klines"
VERSION = "market-brief-v1"
STEP = 3_600_000
LIMIT = 100
MAX_BYTES = 128 * 1024
MAX_TIMESTAMP_MS = 4_102_444_800_000
DECIMAL_TEXT = re.compile(r"[0-9]+(?:\.[0-9]+)?",re.ASCII)


def now_ms():
    return int(time() * 1000)


def scope(symbol):
    if symbol not in SYMBOLS:
        raise ValueError("unsupported pilot instrument")
    return {"instrument": symbol, "venue": "binance_us", "market_type": "spot",
            "timeframe": "1h", "quote": "USDT"}


def acquire(client, symbol, clock=now_ms):
    scope(symbol)
    start = clock()
    params = {"symbol": symbol, "interval": "1h", "limit": LIMIT}
    payload = bytearray()
    with client.stream("GET", URL, params=params) as response:
        response.raise_for_status()
        for chunk in response.iter_bytes():
            if len(payload) + len(chunk) > MAX_BYTES:
                raise ValueError("oversized source response")
            payload.extend(chunk)
    captured = clock()
    if captured < start:
        raise ValueError("clock moved backwards")
    return bytes(payload), start, captured


def validate_closed_values(row):
    # Binance.US REST OHLCV fields are decimal strings. Check exact decimal
    # ordering before converting to the existing binary64 calculation contract.
    values=[]
    for item in row[1:6]:
        if not isinstance(item,str) or len(item)>64 or not DECIMAL_TEXT.fullmatch(item):
            raise ValueError("invalid OHLCV decimal text")
        values.append(Decimal(item))
    opening,high,low,closing,volume=values
    if min(opening,high,low,closing)<=0 or volume<0 or low>min(opening,closing) or high<max(opening,closing):
        raise ValueError("invalid exact OHLCV ordering")


def analyze(symbol, raw, requested_ms, captured_ms, *, include_regime=False):
    context = scope(symbol)
    if (type(requested_ms) is not int or type(captured_ms) is not int
            or not 10**12 <= requested_ms <= captured_ms <= MAX_TIMESTAMP_MS):
        raise ValueError("invalid ingestion timestamp")
    if len(raw) > MAX_BYTES:
        raise ValueError("oversized source response")
    rows = json.loads(raw)
    if not isinstance(rows, list) or not 65 <= len(rows) <= LIMIT:
        raise ValueError("unexpected kline count")
    closed = []
    starts = set()
    for row in rows:
        if not isinstance(row, list) or len(row) != 12 or type(row[0]) is not int or type(row[6]) is not int:
            raise ValueError("malformed Binance.US row")
        start, end = row[0], row[6]
        if start in starts or start % STEP or end != start + STEP - 1 or not 10**12 <= start <= captured_ms:
            raise ValueError("invalid or duplicate candle timestamp")
        starts.add(start)
        # Exclude unfinished candles using request time to avoid crossing-boundary leakage.
        if end < requested_ms:
            validate_closed_values(row)
            closed.append(row)
    bars = normalize_klines(closed, "1h")
    if len(bars) < 64:
        raise ValueError("insufficient closed history")
    observed = bars[-1][1]
    if observed != requested_ms // STEP * STEP or captured_ms - observed >= 2 * STEP:
        raise ValueError("stale or incomplete closed candles")
    closes = [b[5] for b in bars]
    returns = [math.log(b)-math.log(a) for a, b in zip(closes, closes[1:])]
    def direction(value):
        return "UP" if value > 0 else "DOWN" if value < 0 else "FLAT"
    # 4h context uses complete, UTC-aligned groups of four hourly bars.
    groups = [bars[i:i+4] for i in range(len(bars)-3)
              if bars[i][0] % (4*STEP) == 0]
    if len(groups) < 2:
        raise ValueError("insufficient 4h context")
    move4 = close_return_pct(groups[-2][-1][5], groups[-1][-1][5])
    move24 = close_return_pct(closes[-25], closes[-1])
    recent = bars[-24:]
    low, high = min(b[4] for b in recent), max(b[3] for b in recent)
    state = {"close": closes[-1], "return_1h_pct": close_return_pct(closes[-2], closes[-1]), "return_24h_pct": move24,
             "last_complete_4h_return_pct": move4, "last_complete_4h_end_ms": groups[-1][-1][1],
             "realized_hourly_log_volatility_24h_pct": 100 * stdev(returns[-24:]),
             "range_low_24h": low, "range_high_24h": high,
             "base_volume_24h": sum(b[6] for b in recent),
             "mean_close_24h": mean(closes[-24:])}
    if not all(math.isfinite(value) for value in state.values()):
        raise ValueError("non-finite calculated market state")
    alignment = "ALIGNED" if direction(move4) == direction(move24) else "CONFLICT"
    hypothesis = {"kind": "DIRECTIONAL_CONTINUATION", "direction": direction(move24),
                  "support": ["24h close-to-close direction"],
                  "challenge": ["4h direction conflicts"] if alignment == "CONFLICT" else
                               ["price alignment alone cannot establish continuation"],
                  "confirmation": {"metric": "closed_price", "operator": ">" if move24 > 0 else "<",
                                   "threshold": high if move24 > 0 else low} if move24 else None,
                  "invalidation": {"metric": "closed_price", "operator": "<" if move24 > 0 else ">",
                                   "threshold": low if move24 > 0 else high} if move24 else None,
                  "expires_ms": observed + 24*STEP,
                  "status": "UNPROVEN"}
    evidence = {"source": SOURCE, "source_url": URL, "request": {"symbol": symbol, "interval": "1h", "limit": LIMIT},
                **context, "observation_time_ms": observed, "request_time_ms": requested_ms,
                "ingestion_time_ms": captured_ms, "freshness_ms": captured_ms-observed,
                "quality": "VALIDATED_CLOSED_CONTIGUOUS", "raw_sha256": digest(raw),
                "bar_count": len(bars), "calculation_reference": VERSION}
    evidence_id = digest(canonical(evidence))
    result = {"kind": "VETO_MARKET_BRIEF", "version": VERSION, "mode": "RULE_BASED",
            "context": context, "facts": state, "timeframe_alignment": alignment,
            "hypothesis": hypothesis, "decision": "WAIT",
            "evidence": {**evidence, "id": evidence_id},
            "limitations": ["single spot venue; USDT quote", "no current tick or order book",
                            "no funding, open interest, macro or news evidence",
                            "no causal attribution or calibrated probability", "not a trading signal"]}
    if include_regime:
        from .regime import evaluate
        result["market_regime"] = evaluate(bars,evidence_id)
    return result


def compare(current, previous, *, previous_available_ms=None):
    if previous is None:
        return {"status": "NO_PREVIOUS_OBSERVATION"}
    if (previous.get("kind") != "VETO_MARKET_BRIEF" or previous.get("version") != VERSION
            or previous.get("context") != current["context"]):
        raise ValueError("incompatible previous analysis")
    old, new = previous["evidence"]["observation_time_ms"], current["evidence"]["observation_time_ms"]
    if old >= new:
        raise ValueError("comparison needs strictly later observation")
    hypothesis = previous["hypothesis"]
    price = current["facts"]["close"]
    def hit(rule):
        if rule is None:
            return False
        if rule["operator"] == ">":
            return price > rule["threshold"]
        if rule["operator"] == "<":
            return price < rule["threshold"]
        raise ValueError("invalid comparison rule")
    known=previous["evidence"]["ingestion_time_ms"]
    if previous_available_ms is not None:
        if type(previous_available_ms) is not int or previous_available_ms<known:
            raise ValueError("invalid previous publication time")
        known=previous_available_ms
    # No prospective confirmation across a gap or before publication.
    status = ("NO_DIRECTION" if hypothesis["direction"]=="FLAT" else
              "INCONCLUSIVE_GAP" if new-old!=STEP or new<=known else
              "EXPIRED" if new > hypothesis["expires_ms"] else
              "INVALIDATED_AT_OBSERVATION" if hit(hypothesis["invalidation"]) else
              "CONFIRMED_CONDITION_AT_OBSERVATION" if hit(hypothesis["confirmation"]) else "UNRESOLVED")
    change=100*(price/previous["facts"]["close"]-1)
    if not math.isfinite(change):
        raise ValueError("non-finite observation change")
    return {"status": "COMPARED", "previous_evidence_id": previous["evidence"]["id"],
            "elapsed_ms": new-old, "close_change_pct": change,
            "alignment_changed": current["timeframe_alignment"] != previous["timeframe_alignment"],
            "hypothesis_observation": status, "limitations": ["current close only; path not evaluated"]}


def run(symbol, *, client, objects=None, previous_id=None, clock=now_ms, track_memory=False, previous_available_ms=None, previous_index=None):
    started = monotonic()
    if previous_index is not None and previous_id is None:
        raise ValueError("prior index requires an artifact")
    if previous_id and objects is None:
        raise ValueError("previous comparison requires artifact store")
    previous = None
    if previous_id:
        prior_bytes=objects.get(previous_id,max_bytes=256*1024)
        if digest(prior_bytes)!=previous_id:
            raise ValueError("prior artifact checksum mismatch")
        previous=json.loads(prior_bytes)
        e=previous["evidence"]
        from .observation_index import verify_index
        verify_index(previous_index,previous,previous_id,previous_available_ms)
        source=objects.get(e["raw_sha256"],max_bytes=MAX_BYTES)
        if digest(source)!=e["raw_sha256"]:
            raise ValueError("prior source checksum mismatch")
        rebuilt=analyze(symbol,source,e["request_time_ms"],e["ingestion_time_ms"],include_regime=True)
        for field in ("kind","version","mode","context","facts","evidence","hypothesis","decision","timeframe_alignment"):
            if rebuilt[field]!=previous[field]:
                raise ValueError("prior observation computation mismatch")
        from .activation_receipt import verify
        verify(previous,rebuilt)
        if track_memory:
            from .financial_memory import validate_checkpoint
            validate_checkpoint(previous)
    # Reject inconsistent prior evidence before requesting a new market snapshot.
    raw, requested, captured = acquire(client, symbol, clock)
    brief = analyze(symbol, raw, requested, captured, include_regime=True)
    from .challenge import evaluate
    brief["challenge_assessment"] = evaluate(brief)
    from .hypothesis_book import build as build_hypotheses
    brief["hypothesis_book"] = build_hypotheses(brief)
    from .global_context import configured_context
    brief["global_context"] = configured_context(captured, objects)
    if brief["global_context"]["facts"]:
        brief["limitations"] = [x if x != "no funding, open interest, macro or news evidence" else
                                 "no funding, open interest or news evidence; macro context is partial" for x in brief["limitations"]]
    brief["evolution"] = compare(brief, previous, previous_available_ms=previous_available_ms)
    if track_memory:
        if objects is None:
            raise ValueError("financial memory requires immutable storage")
        from .financial_memory import advance
        brief["financial_memory"] = advance(brief, previous, previous_available_ms=previous_available_ms)
    brief["observability"] = {"provider_requests": 1, "llm_calls": 0, "training_runs": 0,
                              "acquisition_analysis_ms": round((monotonic()-started)*1000, 2),
                              "llm_cost_usd": 0, "infrastructure_cost_usd": None}
    if objects is not None:
        if objects.put(raw) != brief["evidence"]["raw_sha256"]:
            raise ValueError("raw receipt checksum mismatch")
        data = canonical(brief)
        artifact = objects.put(data)
        if artifact != digest(data):
            raise ValueError("brief checksum mismatch")
        return {**brief, "artifact_id": artifact}
    return brief


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--symbol", required=True, choices=SYMBOLS)
    parser.add_argument("--previous-id")
    parser.add_argument("--persist", action="store_true")
    args = parser.parse_args()
    if os.getenv("VETO_MARKET_BRIEF_SOURCE_APPROVED") != "true":
        parser.error("source approval required")
    if args.previous_id and not args.persist:
        parser.error("previous comparison requires --persist")
    with httpx.Client(timeout=8, follow_redirects=False, trust_env=False) as client:
        result = run(args.symbol, client=client, objects=configured_objects() if args.persist else None,
                     previous_id=args.previous_id)
    print(canonical(result).decode())


if __name__ == "__main__":
    main()
