"""E3.13 local append-only-by-convention evidence ledger and publication gate.

Local JSONL files are NOT tamper-proof. Independent archival, licensed data,
reviewer verification and OOS attestation must occur outside this module.
"""
import hashlib
import json
import math
from pathlib import Path


class EvidenceLedgerError(ValueError):
    pass


def _canonical(value):
    try:
        return json.dumps(value, sort_keys=True, ensure_ascii=False,
                          separators=(",", ":"), allow_nan=False).encode("utf-8")
    except (TypeError, ValueError) as exc:
        raise EvidenceLedgerError("non-canonical JSON record") from exc


def _sha(value):
    return hashlib.sha256(_canonical(value)).hexdigest()


def _load(path):
    entries = []
    previous = "0" * 64
    target = Path(path)
    if not target.exists():
        return entries, previous
    with target.open("r", encoding="utf-8") as stream:
        for line_number, line in enumerate(stream, 1):
            if not line.strip():
                raise EvidenceLedgerError(f"blank ledger line {line_number}")
            try:
                entry = json.loads(line, parse_constant=lambda _: (_ for _ in ()).throw(ValueError("nonfinite")))
            except (ValueError, TypeError) as exc:
                raise EvidenceLedgerError(f"invalid ledger JSON at {line_number}") from exc
            if not isinstance(entry, dict) or set(entry) != {"sequence", "previous_sha256", "payload", "entry_sha256"}:
                raise EvidenceLedgerError(f"invalid ledger entry at {line_number}")
            if type(entry["sequence"]) is not int or entry["sequence"] != line_number:
                raise EvidenceLedgerError(f"sequence mismatch at {line_number}")
            if entry["previous_sha256"] != previous:
                raise EvidenceLedgerError(f"broken chain at {line_number}")
            content = {key: entry[key] for key in ("sequence", "previous_sha256", "payload")}
            if entry["entry_sha256"] != _sha(content):
                raise EvidenceLedgerError(f"checksum mismatch at {line_number}")
            previous = entry["entry_sha256"]
            entries.append(entry)
    return entries, previous


def verify_ledger(path):
    entries, head = _load(path)
    return {"entries": len(entries), "head_sha256": head,
            "external_integrity_attestation": False,
            "status": "LOCAL_HASH_CHAIN_VERIFIED_ONLY"}


def append_evidence(path, payload):
    """Single-writer only. Not safe against concurrent writers or malicious edits."""
    if not isinstance(payload, dict):
        raise EvidenceLedgerError("payload must be object")
    for key in ("experiment_id", "protocol_sha256", "result_status"):
        if not isinstance(payload.get(key), str) or not payload[key].strip():
            raise EvidenceLedgerError("missing " + key)
    _canonical(payload)
    entries, previous = _load(path)
    content = {"sequence": len(entries) + 1, "previous_sha256": previous,
               "payload": payload}
    entry = {**content, "entry_sha256": _sha(content)}
    with Path(path).open("a", encoding="utf-8") as stream:
        stream.write(_canonical(entry).decode("utf-8") + "\n")
    return entry


def publication_gate(entry, *, external_preregistration=False,
                     licensed_data_verified=False, sealed_holdout_verified=False,
                     independent_replication_verified=False,
                     reviewer_approved=False):
    """Never infer proof from local records or user-supplied boolean flags.

    The flags describe assertions only; without independently verifiable
    attestations the public status MUST remain 'unverified'.
    """
    if not isinstance(entry, dict) or not isinstance(entry.get("payload"), dict):
        raise EvidenceLedgerError("invalid evidence entry")
    assertions = {
        "external_preregistration_asserted": external_preregistration is True,
        "licensed_data_asserted": licensed_data_verified is True,
        "sealed_holdout_asserted": sealed_holdout_verified is True,
        "independent_replication_asserted": independent_replication_verified is True,
        "reviewer_approval_asserted": reviewer_approved is True,
    }
    return {
        "experiment_id": entry["payload"].get("experiment_id"),
        "ledger_entry_sha256": entry.get("entry_sha256"),
        "assertions": assertions,
        "public_status": "UNVERIFIED_RESEARCH_IN_PROGRESS",
        "publication_approved": False,
        "scientific_discovery": False,
        "reason": "No independently validated external attestations",
    }
