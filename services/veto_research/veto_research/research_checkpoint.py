"""Bounded native research checkpoint; authorization and replay belong to server."""
import hashlib
import json

from .research_passport import SECTIONS, STATES, _canonical
MAX_BYTES = 270 * 1024


def _digest(value):
    return hashlib.sha256(_canonical(value)).hexdigest()


def build(question, scope, cutoff, evidence):
    """Freeze an attempted prefix at the original cutoff, without storing prompt text."""
    if (not isinstance(question, str) or not isinstance(scope, dict)
            or type(cutoff) is not int or not 10**12 <= cutoff <= 4102444800000
            or not isinstance(evidence, list) or len(evidence) > len(SECTIONS)
            or any(not isinstance(row, dict) or set(row) != {"tool", "payload"}
                   or row["tool"] != SECTIONS[i] or not isinstance(row["payload"], dict)
                   or not isinstance(row["payload"].get("state"), str)
                   or row["payload"]["state"] not in STATES
                   or (row["payload"]["state"] not in ("OBSERVED", "HISTORICAL_STALE")
                       and set(row["payload"]) != {"state"})
                   for i, row in enumerate(evidence))):
        raise ValueError("INVALID_RESEARCH_CHECKPOINT")
    body = {"version": "native-research-checkpoint-v1", "request_hash": _digest([question, scope, cutoff]),
            "as_of_ms": cutoff, "attempted_sections": len(evidence), "evidence": evidence}
    encoded = _canonical(body)
    if len(encoded) > MAX_BYTES:
        raise ValueError("RESEARCH_CHECKPOINT_TOO_LARGE")
    # Return detached data; later mutation of the live evidence cannot alter a checkpoint.
    return {**json.loads(encoded), "checkpoint_hash": hashlib.sha256(encoded).hexdigest()}


def restore(saved, question, scope, cutoff, replay_section):
    """Only trusted actor-scoped callers may load checkpoints and replay archived receipts.

    A digest is not authentication. Require exact independent server replay for every
    attempted section; a mismatch aborts rather than mixing two research snapshots.
    """
    if not isinstance(saved, dict) or not callable(replay_section):
        raise ValueError("INVALID_RESEARCH_CHECKPOINT")
    expected = build(question, scope, cutoff, saved.get("evidence"))
    if _canonical(expected) != _canonical(saved):
        raise ValueError("RESEARCH_CHECKPOINT_MISMATCH")
    for row in expected["evidence"]:
        payload_bytes = _canonical(row["payload"])
        replayed = replay_section(row["tool"], json.loads(payload_bytes), cutoff)
        if _canonical(replayed) != payload_bytes:
            raise ValueError("RESEARCH_CHECKPOINT_REPLAY_MISMATCH")
    return expected["evidence"]
