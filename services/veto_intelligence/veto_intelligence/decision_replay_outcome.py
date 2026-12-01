"""ADV-004B: typed endpoint review; no actual fills or historical source certification."""
from dataclasses import dataclass
from datetime import datetime, timedelta
from hashlib import sha256
import json
from math import isfinite

from .decision_replay_guard import review as review_manifest, _clock, _hash, _unique
from .outcome_resolver import forward_return_bps

VERSION = "decision-replay-outcome-v1"
HORIZONS = {"1h": timedelta(hours=1), "4h": timedelta(hours=4), "24h": timedelta(hours=24)}
MAX_SOURCE_BYTES = 4096


@dataclass(frozen=True, slots=True)
class OutcomeReference:
    decision_id: str
    decision_version: int
    manifest_sha256: str
    horizon: str
    artifact_sha256: str
    indexed_at: datetime


def _price_artifact(read, artifact_hash, instrument):
    if not _hash(artifact_hash):
        raise ValueError("invalid source digest")
    raw = read(artifact_hash, max_bytes=MAX_SOURCE_BYTES)
    if (not isinstance(raw, bytes) or not 1 <= len(raw) <= MAX_SOURCE_BYTES
            or sha256(raw).hexdigest() != artifact_hash):
        raise ValueError("source bytes mismatch")
    row = json.loads(raw.decode("utf-8"), object_pairs_hook=_unique)
    if (not isinstance(row, dict) or set(row) != {"version", "instrument_id", "venue", "market_type",
                                                   "quote", "observed_at", "available_at", "close"}
            or row["version"] != "replay-close-receipt-v1" or row["instrument_id"] != instrument
            or instrument not in ("BTCUSDT", "ETHUSDT", "SOLUSDT")
            or (row["venue"], row["market_type"], row["quote"]) != ("binance_us", "spot", "USDT")
            or type(row["close"]) not in (int, float) or not isfinite(row["close"])
            or not 1e-12 <= row["close"] <= 1e12):
        raise ValueError("unsupported typed price source")
    observed, available = _clock(row["observed_at"]), _clock(row["available_at"])
    if observed > available or observed.minute or observed.second or observed.microsecond or observed.utcoffset() != timedelta(0):
        raise ValueError("invalid hourly close chronology")
    return row, observed, available


def review(decision, raw_manifest, *, review_at, read_artifact, outcome_ref=None):
    """Server-authorized immutable records and bounded content-addressed reader required.

    Receipt bytes are verified, but the trusted writer must independently prove
    exchange origin, actual publication clocks, and prospective decision binding.
    Do not expose this function to arbitrary client-supplied records or readers.
    """
    base = {"version": VERSION, "state": "PREDECISION_UNAVAILABLE", "predecision": None,
            "outcome": None, "outcome_state": "NOT_ASSESSED", "decision": "WAIT",
            "grants_execution_authority": False, "quality_claim": "NOT_ESTABLISHED",
            "publication_provenance_verified_here": False}
    guarded = review_manifest(decision, raw_manifest, review_at=review_at)
    if guarded["state"] != "MANIFEST_CONTRACT_PASSED":
        return base
    pre = guarded["predecision"]
    try:
        if set(pre["features"]) != {"close"} or len(pre["sources"]) != 1:
            return base
        source = pre["sources"][0]
        feature = pre["features"]["close"]
        if feature["source_ids"] != [source["id"]]:
            return base
        row, observed, available = _price_artifact(read_artifact, source["artifact_sha256"], decision.instrument_id)
        if (observed != _clock(source["observed_at"]) or available != _clock(source["available_at"])
                or available > decision.created_at or decision.created_at - observed >= timedelta(hours=2)
                or row["close"] != feature["value"]):
            return base
    except (ValueError, KeyError, TypeError, AttributeError, ArithmeticError, OSError, RecursionError):
        return base
    result = {**base, "state": "TYPED_PREDECISION_BYTES_MATCHED", "predecision": pre,
              "outcome_state": "NOT_REQUESTED"}
    if outcome_ref is None:
        return result
    result["outcome_state"] = "UNAVAILABLE"
    try:
        if (not isinstance(outcome_ref, OutcomeReference) or outcome_ref.decision_id != decision.decision_id
                or type(outcome_ref.decision_version) is not int or outcome_ref.decision_version != decision.decision_version
                or outcome_ref.manifest_sha256 != decision.feature_snapshot_reference
                or outcome_ref.horizon not in HORIZONS or outcome_ref.horizon != decision.horizon
                or not isinstance(outcome_ref.indexed_at, datetime) or outcome_ref.indexed_at.utcoffset() is None):
            return result
        # The frozen reference close precedes the decision; target is measured
        # from decision time, not the earlier reference observation.
        target = decision.created_at + HORIZONS[outcome_ref.horizon]
        if target > review_at:
            return {**result, "outcome_state": "PENDING"}
        later, t, known = _price_artifact(read_artifact, outcome_ref.artifact_sha256, decision.instrument_id)
        if (t != target or not decision.created_at < t <= known <= outcome_ref.indexed_at <= review_at):
            return result
        move = forward_return_bps(row["close"], later["close"])
        if not isfinite(move):
            return result
        return {**result, "outcome_state": "ENDPOINT_OBSERVED", "outcome": {
            "horizon": outcome_ref.horizon, "reference_observed_at": observed.isoformat(),
            "observed_at": t.isoformat(), "available_at": known.isoformat(),
            "artifact_sha256": outcome_ref.artifact_sha256,
            "reference_close": row["close"], "later_close": later["close"],
            "market_move_bps": round(move, 4), "realized_pnl": None,
            "costs_bps": None, "decision_quality": "NOT_ASSESSED",
            "method": "REFERENCE_CLOSE_TO_HORIZON_CLOSE", "execution_simulated": False}}
    except (ValueError, KeyError, TypeError, AttributeError, ArithmeticError, OSError, RecursionError):
        return result
