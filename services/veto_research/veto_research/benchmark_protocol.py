"""Offline cross-model precommitment for the existing finance evaluator.

The expected protocol hash must be held by an independent evaluator before
submissions. Neither a hash nor declared revisions prove blinded execution.
"""
import hashlib
import re

from .finance_benchmark import canonical, digest, evaluate_finance_benchmark
from .benchmark_roster import evaluation_roster

VERSION = "finance-benchmark-protocol-v1"


def _sha(value):
    return isinstance(value, str) and re.fullmatch(r"[a-f0-9]{64}", value) is not None


def _json(value):
    if isinstance(value, dict):
        if any(type(key) is not str for key in value):
            raise ValueError("non-string protocol key")
        for item in value.values():
            _json(item)
    elif isinstance(value, list):
        for item in value:
            _json(item)
    elif type(value) not in (str, int, float, bool, type(None)):
        raise ValueError("non-JSON protocol value")


def _digest(value):
    try:
        _json(value)
        return digest(value)
    except (TypeError, RecursionError, UnicodeError) as exc:
        raise ValueError("invalid protocol JSON") from exc


def build_protocol(cases, participants, *, evaluator_revision, conditions, train_source_hashes):
    """Bind the gold suite, declared models/settings, conditions and training inventory."""
    if not isinstance(evaluator_revision, str) or not re.fullmatch(r"[a-f0-9]{40}", evaluator_revision):
        raise ValueError("full evaluator revision required")
    if not isinstance(conditions, bytes) or not 1 <= len(conditions) <= 1024 * 1024:
        raise ValueError("bounded conditions document required")
    if (not isinstance(participants, list) or not 1 <= len(participants) <= 32
            or any(not isinstance(p, dict) or set(p) != {"model_id", "revision", "settings_sha256"}
                   or not isinstance(p["revision"], str) or not 1 <= len(p["revision"]) <= 200
                   or not p["revision"].strip() or not _sha(p["settings_sha256"])
                   for p in participants)):
        raise ValueError("invalid participant declarations")
    roster = evaluation_roster([p["model_id"] for p in participants], [])
    if (not isinstance(train_source_hashes, list) or not all(_sha(x) for x in train_source_hashes)
            or len(set(train_source_hashes)) != len(train_source_hashes)):
        raise ValueError("invalid declared training source inventory")
    # Validate cases and source overlap using the same evaluator as scoring.
    suite_hash = _digest(cases)
    evaluate_finance_benchmark(cases, [], expected_model_ids=roster,
                               train_source_hashes=train_source_hashes)
    return {"version": VERSION, "suite_hash": suite_hash,
            "evaluator_revision_declared": evaluator_revision,
            "conditions_sha256": hashlib.sha256(conditions).hexdigest(),
            "participants": [dict(p) for p in sorted(participants, key=lambda p: p["model_id"])],
            "train_source_hashes_sha256": _digest(sorted(train_source_hashes)),
            "numeric_conflict_policy": "INVALIDATE_CONFLICTING_FACT_SOURCE_PAIR"}


def score_protocol(protocol, expected_protocol_hash, cases, outputs, *, evaluator_revision,
                   conditions, train_source_hashes):
    """Reject drift against a separately held commitment before scoring responses."""
    if not isinstance(protocol, dict) or not _sha(expected_protocol_hash) or _digest(protocol) != expected_protocol_hash:
        raise ValueError("protocol commitment mismatch")
    expected = build_protocol(cases, protocol.get("participants"), evaluator_revision=evaluator_revision,
                              conditions=conditions, train_source_hashes=train_source_hashes)
    if canonical(protocol) != canonical(expected):
        raise ValueError("protocol inputs mismatch")
    _digest(outputs)
    result = evaluate_finance_benchmark(cases, outputs,
                                        expected_model_ids=[p["model_id"] for p in expected["participants"]],
                                        train_source_hashes=train_source_hashes)
    if result.get("numeric_conflict_policy") != expected["numeric_conflict_policy"]:
        raise ValueError("evaluator scoring policy mismatch")
    return {**result, "protocol_hash": expected_protocol_hash,
            "evaluator_revision_declared": evaluator_revision,
            "conditions_sha256": expected["conditions_sha256"],
            "independent_precommitment_verified": False,
            "participant_execution_verified": False}
