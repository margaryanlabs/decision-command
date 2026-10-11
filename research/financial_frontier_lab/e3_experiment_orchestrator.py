"""E3.12 immutable local experiment registration and reproducible scoring.

This is an offline orchestration skeleton, NOT tamper-proof preregistration:
the researcher controls local files and can rewrite them. Independent
timestamped archival and reviewer sign-off are required before OOS claims.
"""
import hashlib
import json
from pathlib import Path

from research.financial_frontier_lab.e3_baseline_falsification import (
    BenchmarkError, compare_frozen_predictions,
)


class ExperimentError(ValueError):
    pass


REQUIRED = ("experiment_id", "hypothesis", "dataset_sha256", "code_commit",
            "holdout_id", "horizon", "threshold", "imbalance_cutoff",
            "block_length", "replications", "seed", "baseline_id")


def _canonical(data):
    return json.dumps(data, sort_keys=True, separators=(",", ":"),
                      ensure_ascii=False, allow_nan=False).encode("utf-8")


def freeze_protocol(spec):
    """Return deterministic protocol digest; caller must archive externally."""
    if not isinstance(spec, dict):
        raise ExperimentError("protocol must be object")
    missing = [name for name in REQUIRED if name not in spec]
    if missing:
        raise ExperimentError("missing fields: " + ", ".join(missing))
    for name in ("experiment_id", "hypothesis", "dataset_sha256",
                 "code_commit", "holdout_id", "baseline_id"):
        if not isinstance(spec[name], str) or not spec[name].strip():
            raise ExperimentError("invalid " + name)
    digest = spec["dataset_sha256"]
    if len(digest) != 64 or any(c not in "0123456789abcdef" for c in digest):
        raise ExperimentError("dataset_sha256 must be lowercase SHA256 hex")
    if type(spec["horizon"]) is not int or spec["horizon"] <= 0:
        raise ExperimentError("invalid horizon")
    if not isinstance(spec["threshold"], (int, float)) or isinstance(spec["threshold"], bool) or not 0 < spec["threshold"] < 1:
        raise ExperimentError("invalid threshold")
    if not isinstance(spec["imbalance_cutoff"], (int, float)) or isinstance(spec["imbalance_cutoff"], bool) or not 0 <= spec["imbalance_cutoff"] <= 1:
        raise ExperimentError("invalid imbalance cutoff")
    if type(spec["block_length"]) is not int or spec["block_length"] < 2:
        raise ExperimentError("invalid block length")
    if type(spec["replications"]) is not int or not 100 <= spec["replications"] <= 100000:
        raise ExperimentError("invalid replications")
    if type(spec["seed"]) is not int:
        raise ExperimentError("invalid seed")
    try:
        blob = _canonical(spec)
    except (ValueError, TypeError) as exc:
        raise ExperimentError("invalid protocol JSON") from exc
    return {"spec": spec, "protocol_sha256": hashlib.sha256(blob).hexdigest(),
            "external_preregistration_verified": False}


def run_registered_comparison(registration, *, events, candidate, baseline,
                              dataset_sha256, holdout_id):
    """Verify frozen digest and data identity, then score once in this call.

    No persisted access ledger: cannot prevent reruns or holdout overfitting.
    """
    if not isinstance(registration, dict):
        raise ExperimentError("invalid registration")
    spec = registration.get("spec")
    frozen = freeze_protocol(spec)
    if frozen["protocol_sha256"] != registration.get("protocol_sha256"):
        raise ExperimentError("protocol mutated after registration")
    if dataset_sha256 != spec["dataset_sha256"] or holdout_id != spec["holdout_id"]:
        raise ExperimentError("holdout or dataset mismatch")
    try:
        report = compare_frozen_predictions(
            events, candidate, baseline, block_length=spec["block_length"],
            replications=spec["replications"], seed=spec["seed"])
    except (BenchmarkError, ValueError) as exc:
        raise ExperimentError("comparison rejected: " + str(exc)) from exc
    return {
        "experiment_id": spec["experiment_id"],
        "protocol_sha256": frozen["protocol_sha256"],
        "dataset_sha256": dataset_sha256,
        "holdout_id": holdout_id,
        "result": report,
        "external_preregistration_verified": False,
        "sealed_holdout_verified": False,
        "independent_replication_verified": False,
        "scientific_discovery": False,
        "status": "LOCAL_EXPLORATORY_RUN_ONLY",
    }


def save_registration(path, spec):
    """Create-only file to prevent accidental local overwrite, not malicious edits."""
    record = freeze_protocol(spec)
    target = Path(path)
    with target.open("x", encoding="utf-8") as stream:
        stream.write(json.dumps(record, indent=2, sort_keys=True) + "\n")
    return record
