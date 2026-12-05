"""Read-only bridge to existing Genesis completed Binance.US spot observations.

No migration, provider request, object write, worker, public endpoint or
execution authority. Operator must supply independently approved research rights.
"""
import hashlib
import json
import re
from decimal import Decimal, localcontext
from math import isfinite

STEP = 3_600_000
SOURCE = "binance_us_spot_klines"
SYMBOLS = ("BTCUSDT", "ETHUSDT", "SOLUSDT")
MAX_RAW = 128 * 1024
MAX_ARTIFACT = 256 * 1024


def _hash(value):
    return isinstance(value, str) and re.fullmatch(r"[a-f0-9]{64}", value) is not None


def _stamp(value):
    return type(value) is int and 10**12 <= value <= 4_102_444_800_000


def _read(objects, checksum, limit):
    if not _hash(checksum):
        raise ValueError("invalid object digest")
    raw = objects.get(checksum, max_bytes=limit)
    if not isinstance(raw, bytes) or not 0 < len(raw) <= limit or hashlib.sha256(raw).hexdigest() != checksum:
        raise ValueError("object integrity mismatch")
    return raw


def _decimal(value):
    if not isinstance(value, str) or len(value) > 48 or not re.fullmatch(r"[0-9]{1,20}(?:\.[0-9]{1,18})?", value):
        raise ValueError("invalid source decimal")
    return Decimal(value)


def read_index(conn, symbol, period_end):
    """Only exact completed observations; never infer completion from candle time."""
    if symbol not in SYMBOLS or not _stamp(period_end) or period_end % STEP:
        raise ValueError("unsupported observation scope")
    return conn.execute("""
        select symbol, state, source_commit, artifact_id, evidence_id, raw_sha256,
               observed_ms, ceil(extract(epoch from finished_at)*1000)::bigint as available_ms
        from genesis.market_observations
        where symbol=%s and observed_ms=%s and state='complete'
    """, (symbol, period_end)).fetchone()


class ArchiveUnavailable(ValueError):
    """Fixed internal reason; never contains provider or credential details."""


def _validate_request(symbol, period_end, cutoff, now, max_age_ms):
    if (symbol not in SYMBOLS or not all(map(_stamp, (period_end, cutoff, now)))
            or period_end % STEP or not period_end <= cutoff <= now
            or type(max_age_ms) is not int or max_age_ms <= 0 or now-period_end > max_age_ms):
        raise ValueError("invalid or stale request")


def _validate_index(row, symbol, period_end, cutoff):
    if row is None:
        raise ArchiveUnavailable("NO_COMPLETED_OBSERVATION")
    if (not isinstance(row, dict) or row.get("symbol") != symbol or row.get("state") != "complete"
            or row.get("observed_ms") != period_end or not _stamp(row.get("available_ms"))
            or not period_end <= row["available_ms"] <= cutoff
            or not isinstance(row.get("source_commit"), str)
            or not re.fullmatch(r"[a-f0-9]{40}", row["source_commit"])
            or not all(_hash(row.get(k)) for k in ("artifact_id", "evidence_id", "raw_sha256"))):
        raise ValueError("completed index not admitted")


def _validate_grant(grant, symbol, period_end, now):
    if (not isinstance(grant, dict) or grant.get("sourceId") != SOURCE
            or grant.get("symbol") != symbol or grant.get("observationKind") != "AGGRESSOR_FLOW_WINDOW"
            or grant.get("research") is not True or not isinstance(grant.get("rightsReceiptId"), str)
            or not 0 < len(grant["rightsReceiptId"].strip()) <= 256
            or not _stamp(grant.get("validFrom")) or not _stamp(grant.get("validUntil"))
            or grant["validFrom"] > period_end-STEP or grant["validUntil"] <= now):
        raise ArchiveUnavailable("RIGHTS_NOT_ADMITTED")


def project_indexed_flow(row, objects, grant, symbol, period_end, cutoff, now, max_age_ms, *, rebuild):
    """Rebuild source evidence, then export inputs to existing JS positioningFeatures."""
    _validate_request(symbol, period_end, cutoff, now, max_age_ms)
    _validate_grant(grant, symbol, period_end, now)
    _validate_index(row, symbol, period_end, cutoff)
    artifact = json.loads(_read(objects, row["artifact_id"], MAX_ARTIFACT))
    raw = _read(objects, row["raw_sha256"], MAX_RAW)
    context = {"instrument": symbol, "venue": "binance_us", "market_type": "spot", "timeframe": "1h", "quote": "USDT"}
    e = artifact["evidence"]
    if (artifact.get("kind") != "VETO_MARKET_BRIEF" or artifact.get("version") != "market-brief-v1"
            or artifact.get("mode") != "RULE_BASED" or artifact.get("context") != context
            or e.get("id") != row["evidence_id"] or e.get("raw_sha256") != row["raw_sha256"]
            or e.get("source") != SOURCE or e.get("observation_time_ms") != period_end
            or not _stamp(e.get("request_time_ms")) or not _stamp(e.get("ingestion_time_ms"))
            or not period_end <= e["request_time_ms"] <= e["ingestion_time_ms"] <= row["available_ms"]):
        raise ValueError("artifact index mismatch")
    rebuilt = rebuild(symbol, raw, e["request_time_ms"], e["ingestion_time_ms"])
    for key in ("kind", "version", "mode", "context", "facts", "evidence", "hypothesis", "decision", "timeframe_alignment"):
        if rebuilt[key] != artifact[key]:
            raise ValueError("source recomputation mismatch")
    rows = json.loads(raw)
    match = [v for v in rows if isinstance(v, list) and len(v) == 12
             and type(v[0]) is int and v[0] == period_end-STEP]
    if len(match) != 1 or type(match[0][6]) is not int or match[0][6] != period_end-1:
        raise ValueError("missing exact closed period")
    v = match[0]
    total, buy, base, buy_base = map(_decimal, (v[7], v[10], v[5], v[9]))
    if (total <= 0 or buy > total or base <= 0 or buy_base > base
            or type(v[8]) is not int or v[8] <= 0):
        raise ValueError("invalid aggressor volume")
    with localcontext() as ctx:
        ctx.prec = 48
        buy, sell = float(buy), float(total-buy)
    if not all(map(isfinite, (buy, sell, buy+sell))) or buy+sell <= 0:
        raise ValueError("unrepresentable volume")
    identity = {"sourceId": SOURCE, "instrumentId": "BINANCE_US:SPOT:"+symbol,
                "venue": "binance_us", "quoteCurrency": "USDT",
                "observationKind": "AGGRESSOR_FLOW_WINDOW", "evidenceId": row["evidence_id"]}
    receipt = {**identity, "profile": "CRYPTO_SPOT", "assetClass": "crypto", "marketType": "spot",
               "identityConfirmed": True, "session": "24x7", "calendar": "24x7",
               "contractSpecId": "BINANCE_US_SPOT_"+symbol, "revision": row["source_commit"],
               "rightsReceiptId": grant["rightsReceiptId"], "rawDataHash": row["raw_sha256"],
               "coverage": "PARTIAL", "rights": {"research": True},
               "eventAt": period_end, "observedAt": e["ingestion_time_ms"], "availableAt": row["available_ms"]}
    return {"schema": "sentinel-native-spot-flow-v1", "receipt": receipt,
            "feature": {**identity, "unit": "QUOTE_NOTIONAL", "method": "OBSERVED_AGGRESSOR_SIDE",
                        "start": period_end-STEP, "end": period_end, "buy": buy, "sell": sell},
            "artifactId": row["artifact_id"], "sourcePublicationAt": None,
            "rightsValidUntil": grant["validUntil"], "availabilityBasis": "INDEX_FINISHED_AT_NOT_COMMIT_VISIBILITY",
            "availabilityMode": "LOCAL_ADMISSION_ONLY", "commercialReady": False, "tradeAuthorized": False}


def load_indexed_flow(symbol, period_end, cutoff, now, max_age_ms, grant):
    """Existing server worker context only; no user-facing API or writes."""
    import os
    if os.getenv("VETO_MARKET_BRIEF_SOURCE_APPROVED") != "true":
        raise ArchiveUnavailable("SOURCE_APPROVAL_REQUIRED")
    _validate_request(symbol, period_end, cutoff, now, max_age_ms)
    _validate_grant(grant, symbol, period_end, now)
    from . import db
    with db.session() as conn:
        conn.execute("SET TRANSACTION READ ONLY")
        row = read_index(conn, symbol, period_end)
    _validate_index(row, symbol, period_end, cutoff)
    from . import market_brief
    from .objects import configured_objects
    return project_indexed_flow(row, configured_objects(), grant, symbol, period_end, cutoff, now,
                                max_age_ms, rebuild=market_brief.analyze)
