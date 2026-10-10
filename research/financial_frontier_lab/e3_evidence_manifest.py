"""Offline evidence manifest and venue-adapter admission gates for E3.

Does not fetch exchange data, infer license rights, or claim independent review.
"""
import hashlib
import json
from pathlib import Path


class AdmissionError(ValueError):
    pass


REQUIRED = ("venue", "instrument", "contract", "source_url", "license_id",
            "license_evidence", "start_utc", "end_utc", "snapshot_protocol",
            "delta_protocol", "sequence_semantics", "snapshot_bridge",
            "checksum_procedure", "reviewer", "reviewed_at_utc")


def sha256_file(path: str) -> str:
    digest = hashlib.sha256()
    with open(path, "rb") as source:
        for chunk in iter(lambda: source.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def validate_manifest(manifest: dict, raw_path: str) -> dict:
    """Fail closed until explicit evidence exists; never auto-approve licenses."""
    if not isinstance(manifest, dict):
        raise AdmissionError("manifest must be object")
    missing = [key for key in REQUIRED if not isinstance(manifest.get(key), str)
               or not manifest[key].strip()]
    if missing:
        raise AdmissionError("missing admission evidence: " + ", ".join(missing))
    if manifest.get("license_verified") is not True:
        raise AdmissionError("license requires explicit human verification")
    if manifest.get("sequence_continuity_verified") is not True:
        raise AdmissionError("venue-specific continuity requires independent verification")
    if manifest.get("independent_review_verified") is not True:
        raise AdmissionError("independent review is required")
    if manifest["start_utc"] >= manifest["end_utc"]:
        raise AdmissionError("invalid chronological range")
    path = Path(raw_path)
    if not path.is_file() or path.is_symlink():
        raise AdmissionError("raw source must be a regular local file")
    actual = sha256_file(str(path))
    expected = manifest.get("raw_sha256")
    if not isinstance(expected, str) or len(expected) != 64 or actual != expected.lower():
        raise AdmissionError("raw bytes SHA256 mismatch")
    return {"status": "MANIFEST_ADMITTED_NOT_SCIENTIFICALLY_REPLICATED",
            "raw_sha256": actual, "venue": manifest["venue"],
            "instrument": manifest["instrument"], "contract": manifest["contract"]}


def evidence_receipt(manifest: dict, raw_path: str) -> str:
    return json.dumps(validate_manifest(manifest, raw_path), sort_keys=True,
                      separators=(",", ":"))
