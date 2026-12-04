"""Operator-pinned, read-only source context. Never calls market providers."""
import json
import os
import re

from . import microstructure as m
from . import derivatives

VERSION = "microstructure-context-v1"
MAX_RECEIPT = 32 * 1024
# Conservative research policies; not exchange freshness guarantees.
MAX_AGE = {"depth": 15000, "open_interest": 60000, "funding": 86400000}


def read(objects, artifact_id, source, symbol, as_of_ms, *, historical=False):
    if source not in m.SOURCES or symbol not in m.SYMBOLS or not m.stamp(as_of_ms):
        raise ValueError("invalid context scope")
    if not isinstance(artifact_id, str) or not re.fullmatch(r"[a-f0-9]{64}", artifact_id):
        raise ValueError("invalid artifact identity")
    raw = objects.get(artifact_id, max_bytes=MAX_RECEIPT)
    if len(raw) > MAX_RECEIPT or m.digest(raw) != artifact_id:
        raise ValueError("receipt checksum mismatch")
    r = json.loads(raw)
    requested, captured = r["requested_ms"], r["captured_ms"]
    if not m.stamp(requested) or not m.stamp(captured) or not 0 <= captured-requested <= 10000 or captured > as_of_ms:
        raise ValueError("invalid receipt chronology")
    # Depth has no provider timestamp: use the earliest local capture time.
    origin = requested if source == "depth" else r["provider_time_ms"]
    if not m.stamp(origin) or origin > captured:
        raise ValueError("invalid source timestamp")
    if historical and source not in derivatives.MAX_GAP_MS:
        raise ValueError("historical source not supported")
    age_limit = MAX_AGE[source] + (derivatives.MAX_GAP_MS[source] if historical else 0)
    if as_of_ms-origin > age_limit or as_of_ms-captured > age_limit:
        return None
    payload_id = r["raw_sha256"]
    if not isinstance(payload_id, str) or not re.fullmatch(r"[a-f0-9]{64}", payload_id):
        raise ValueError("invalid raw identity")
    payload = objects.get(payload_id, max_bytes=m.MAX_BYTES)
    if m.digest(payload) != payload_id or m.project(source, symbol, payload, requested, captured) != r:
        raise ValueError("snapshot recomputation mismatch")
    result = {**r, "artifact_id": artifact_id, "valid_until_ms": origin+MAX_AGE[source]}
    if source == "depth":
        from .liquidity import analyze
        result["liquidity"] = analyze(payload, r)
    return result


def previous_delta(current, objects=None, store_factory=None):
    """Optional historical comparison only; never writes or calls a market provider."""
    source = current["source"]
    symbol = current["scope"]["instrument"]
    if source not in derivatives.MAX_GAP_MS or os.getenv("VETO_USDM_CONTEXT_SOURCE_APPROVED") != "true":
        return None
    prior_id = os.getenv(f"VETO_MICROSTRUCTURE_{symbol}_{source.upper()}_PREVIOUS_ARTIFACT_ID", "")
    if not prior_id:
        return None
    try:
        if objects is None:
            if store_factory is None:
                from .objects import configured_objects
                store_factory = configured_objects
            objects = store_factory()
        previous = read(objects, prior_id, source, symbol, current["captured_ms"], historical=True)
        return derivatives.compare(previous, current) if previous is not None else None
    except Exception:
        # Missing or invalid historical evidence must not suppress current data.
        return None


def configured(symbol, as_of_ms, objects=None, store_factory=None):
    if symbol not in m.SYMBOLS or not m.stamp(as_of_ms):
        raise ValueError("invalid context scope")
    facts, missing = {}, {}
    for source in m.SOURCES:
        flag = "VETO_SPOT_DEPTH_SOURCE_APPROVED" if source == "depth" else "VETO_USDM_CONTEXT_SOURCE_APPROVED"
        artifact = os.getenv(f"VETO_MICROSTRUCTURE_{symbol}_{source.upper()}_ARTIFACT_ID", "")
        if os.getenv(flag) != "true" or not artifact:
            missing[source] = "NOT_CONFIGURED"
            continue
        try:
            if objects is None:
                if store_factory is None:
                    from .objects import configured_objects
                    store_factory = configured_objects
                objects = store_factory()
            r = read(objects, artifact, source, symbol, as_of_ms)
            if r is None:
                missing[source] = "STALE"
            else:
                facts[source] = r
                delta = previous_delta(r, objects=objects)
                if delta is not None:
                    r["derivatives_delta"] = delta
        except Exception:
            missing[source] = "UNAVAILABLE"
    return {"version": VERSION, "symbol": symbol, "as_of_ms": as_of_ms,
            "status": "READY" if len(facts)==len(m.SOURCES) else "PARTIAL" if facts else "UNAVAILABLE",
            "facts": facts, "missing": missing, "decision": "WAIT",
            "grants_execution_authority": False, "used_for_hypothesis": False,
            "snapshot_only": True, "risk_firewall_status": "NOT_EVALUATED"}
