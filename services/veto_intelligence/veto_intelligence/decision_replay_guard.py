"""ADV-004A: verify frozen predecision manifest before replay presentation.

Trusted server records only. Hashes bind bytes, not historical source truth.
"""
from datetime import datetime
from hashlib import sha256
import json
from math import isfinite
import re

from .decision_evidence_passport import DecisionRecordEvidence, build_decision_evidence_passport

VERSION = "decision-replay-guard-v1"
MAX_BYTES = 65536
HEX = re.compile(r"[a-f0-9]{64}")
NAME = re.compile(r"[A-Za-z0-9_.:-]{1,80}")


def _unique(pairs):
    result = {}
    for k, v in pairs:
        if k in result:
            raise ValueError("duplicate JSON key")
        result[k] = v
    return result


def _clock(value):
    if not isinstance(value, str) or len(value) > 40:
        raise ValueError("invalid source time")
    dt = datetime.fromisoformat(value)
    if dt.utcoffset() is None:
        raise ValueError("timezone required")
    return dt


def _name(value):
    return isinstance(value, str) and NAME.fullmatch(value) is not None


def _hash(value):
    return isinstance(value, str) and HEX.fullmatch(value) is not None


def review(decision, raw_manifest, *, review_at):
    """Return only original, bound features; no outcome input or recomputed decision.

    Caller must authorize access and supply an immutable server decision record
    and independently validated publication/source lineage. Client casebooks are
    not an admissible authority. This guard cannot verify those prerequisites.
    """
    unavailable = {"version": VERSION, "state": "UNAVAILABLE", "predecision": None,
                   "outcome": None, "decision": "WAIT", "grants_execution_authority": False}
    try:
        if (not isinstance(decision, DecisionRecordEvidence) or not isinstance(review_at, datetime)
                or review_at.utcoffset() is None or decision.created_at.utcoffset() is None
                or decision.expires_at.utcoffset() is None or review_at < decision.created_at
                or type(decision.decision_version) is not int or decision.decision_version < 1
                or not isinstance(raw_manifest, bytes) or not 1 <= len(raw_manifest) <= MAX_BYTES
                or not _hash(decision.feature_snapshot_reference)
                or sha256(raw_manifest).hexdigest() != decision.feature_snapshot_reference):
            return unavailable
        passport = build_decision_evidence_passport(decision)
        m = json.loads(raw_manifest.decode("utf-8"), object_pairs_hook=_unique)
        if (not isinstance(m, dict) or set(m) != {"version", "decision_id", "decision_version", "instrument_id", "sources", "features"}
                or m["version"] != "predecision-manifest-v1"
                or m["decision_id"] != decision.decision_id
                or type(m["decision_version"]) is not int or m["decision_version"] != decision.decision_version
                or m["instrument_id"] != decision.instrument_id
                or not isinstance(m["sources"], list) or not 1 <= len(m["sources"]) <= 40
                or not isinstance(m["features"], dict) or not 1 <= len(m["features"]) <= 120):
            return unavailable
        sources = {}
        for row in m["sources"]:
            if (not isinstance(row, dict) or set(row) != {"id", "artifact_sha256", "observed_at", "available_at"}
                    or not _name(row["id"]) or row["id"] in sources or not _hash(row["artifact_sha256"])
                    or not _clock(row["observed_at"]) <= _clock(row["available_at"]) <= decision.created_at):
                return unavailable
            sources[row["id"]] = row
        for name, row in m["features"].items():
            if (not _name(name) or not isinstance(row, dict) or set(row) != {"value", "source_ids"}
                    or type(row["value"]) not in (int, float) or not isfinite(row["value"])
                    or not isinstance(row["source_ids"], list) or not 1 <= len(row["source_ids"]) <= 40
                    or any(not _name(x) or x not in sources for x in row["source_ids"])
                    or len(set(row["source_ids"])) != len(row["source_ids"])):
                return unavailable
        return {**unavailable, "state": "MANIFEST_CONTRACT_PASSED",
                "predecision": {"passport_key": passport.passport_key,
                    "manifest_sha256": decision.feature_snapshot_reference,
                    "decision_id": decision.decision_id, "decision_version": decision.decision_version,
                    "instrument_id": decision.instrument_id, "original_state": decision.decision,
                    "original_model_version": decision.model_version,
                    "original_calculation_version": decision.calculation_version,
                    "decision_at": decision.created_at.isoformat(),
                    "sources": m["sources"], "features": m["features"]},
                "source_replay_verified_here": False, "publication_provenance_verified_here": False,
                "outcome_state": "NOT_ASSESSED", "quality_claim": "NOT_ESTABLISHED"}
    except (ValueError, KeyError, TypeError, AttributeError, ArithmeticError, RecursionError):
        return unavailable
