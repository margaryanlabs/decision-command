"""Project Zero: strictly offline historical USD-M L2 replay proof (research only).

Input JSONL: a snapshot {type,symbol,lastUpdateId,E,bids,asks}, followed
by buffered Binance diff messages {type:'diff',s,E,U,u,pu,b,a}.
Neither external provenance nor scientific/predictive usefulness is established.
"""
from __future__ import annotations
from dataclasses import dataclass, asdict
import hashlib
import json
from math import isfinite
from pathlib import Path

from .engine import digest


@dataclass(frozen=True)
class DepthFrame:
    ts_ms: int
    bids: tuple[tuple[float, float], ...]
    asks: tuple[tuple[float, float], ...]


def levels(values, *, update=False):
    if not isinstance(values, list) or (not values and not update):
        raise ValueError("Missing depth levels")
    result = {}
    for entry in values:
        if not isinstance(entry, list) or len(entry) != 2:
            raise ValueError("Malformed level")
        try:
            price, qty = map(float, entry)
        except (TypeError, ValueError) as exc:
            raise ValueError("Invalid depth numeric level") from exc
        if not isfinite(price) or not isfinite(qty) or price <= 0 or qty < 0 or (qty == 0 and not update):
            raise ValueError("Invalid depth level")
        if price in result:
            raise ValueError("Duplicated depth price in message")
        result[price] = qty
    return result


def reconstruct(path: Path, *, symbol: str, max_bytes=80_000_000, max_events=100_000, max_gap_ms=10_000):
    if symbol not in {"BTCUSDT", "ETHUSDT", "SOLUSDT"}:
        raise ValueError("Unsupported research symbol")
    if not path.is_file() or path.stat().st_size > max_bytes:
        raise ValueError("Missing or oversized L2 archive")
    raw = path.read_bytes()
    lines = raw.splitlines()
    if len(lines) < 2 or len(lines) > max_events + 100:
        raise ValueError("Snapshot and bounded diff events required")
    try:
        snap = json.loads(lines[0])
        if snap.get("type") != "snapshot" or snap.get("symbol") != symbol:
            raise ValueError("Incorrect snapshot instrument/type")
        initial_id = snap["lastUpdateId"]
        if type(initial_id) is not int or initial_id < 0:
            raise ValueError("Invalid snapshot update ID")
        bids, asks = levels(snap["bids"]), levels(snap["asks"])
    except (KeyError, TypeError, json.JSONDecodeError) as exc:
        raise ValueError("Malformed snapshot") from exc
    if max(bids) >= min(asks):
        raise ValueError("Crossed initial book")
    applied, ignored, started = 0, 0, False
    previous_id, previous_ms = initial_id, None
    frames = []
    for encoded in lines[1:]:
        try:
            event = json.loads(encoded)
            if event.get("type") != "diff" or event.get("s") != symbol:
                raise ValueError("Mixed instrument or stream")
            U, u, pu, ms = (event[k] for k in ("U", "u", "pu", "E"))
            if any(type(x) is not int for x in (U, u, pu, ms)) or not (0 <= U <= u and pu >= 0 and ms > 0):
                raise ValueError("Invalid diff IDs or time")
            change_b, change_a = levels(event["b"], update=True), levels(event["a"], update=True)
        except (KeyError, TypeError, json.JSONDecodeError) as exc:
            raise ValueError("Malformed L2 diff") from exc
        # First buffered event can precede the REST snapshot timestamp.
        if previous_ms is not None and (ms <= previous_ms or ms - previous_ms > max_gap_ms):
            raise ValueError("Timestamp reversal or unobserved interval")
        previous_ms = ms
        if not started and u < initial_id:
            ignored += 1
            continue
        if not started:
            if not U <= initial_id <= u:
                raise ValueError("Diff stream does not bridge snapshot update ID")
            started = True
        elif pu != previous_id:
            raise ValueError("Broken pu sequence: missing historical L2 event")
        if applied and u <= previous_id:
            raise ValueError("Regressing or duplicated depth update ID")
        for book, changes in ((bids, change_b), (asks, change_a)):
            for px, qty in changes.items():
                if qty == 0:
                    book.pop(px, None)
                else:
                    book[px] = qty
        if not bids or not asks or max(bids) >= min(asks):
            raise ValueError("Reconstructed book empty, locked or crossed")
        previous_id = u
        frames.append(DepthFrame(ms, tuple(sorted(bids.items(), reverse=True)), tuple(sorted(asks.items()))))
        applied += 1
        if applied > max_events:
            raise ValueError("Excessive L2 messages")
    if not frames:
        raise ValueError("No snapshot-bridging diff events")
    return {
        "authority": "RESEARCH_ONLY", "source_validation": "LOCAL_SEQUENCES_ONLY_SOURCE_UNVERIFIED",
        "file_sha256": hashlib.sha256(raw).hexdigest(), "symbol": symbol,
        "snapshot_update_id": initial_id, "last_update_id": previous_id,
        "applied_events": applied, "discarded_stale_events": ignored,
        "first_event_ms": frames[0].ts_ms, "last_event_ms": frames[-1].ts_ms,
        "frames": len(frames), "historical_l2_available": "NOT_EXTERNALLY_VERIFIED",
        "production_admission": "BLOCKED",
    }, frames


def audit_file(path: Path, *, symbol: str, band_bps: float = 5) -> dict:
    audit, frames = reconstruct(path, symbol=symbol)
    result = {"audit": audit, "hypothesis_id": "FF-E1-L2-20261010",
              "descriptive_resilience": None, "scientific_discovery": False,
              "predictive_E1_validated": False,
              "limitations": [
                  "Source, archive rights and complete upstream delivery cannot be proven by local replay.",
                  "No out-of-sample targets, model comparison, calibration or independent replication.",
              ]}
    if len(frames) >= 10:
        # Existing validated-offline prototype. Do not bypass truncated bands/gaps.
        from veto_intelligence.research_e1_resilience import measure_resilience
        result["descriptive_resilience"] = asdict(
            measure_resilience(frames, as_of_ms=frames[-1].ts_ms, band_bps=band_bps))
    result["report_sha256"] = digest(result)
    return result
