"""Strict deterministic E1a experiment re-execution from immutable raw bars.

Checks whether the known algorithm exactly recreates a *stored* experiment.
An exact technical replay is NOT an independent dataset, external audit, alpha,
statistical confirmation, upstream Binance signature or scientific discovery.
"""
from __future__ import annotations

import hashlib
import json
from pathlib import Path
import re
import sqlite3

from .engine import PROTOCOL, canonical, digest, read_bars, run_e1a

ALLOWED = frozenset(("BTCUSDT", "ETHUSDT", "SOLUSDT"))
RECORD_ID = re.compile(r"^[a-f0-9]{64}$")


def replay_experiments(home: Path, *, experiment_id: str | None = None,
                       max_experiments: int = 3) -> dict:
    if (type(max_experiments) is not int or not 1 <= max_experiments <= 3 or
            experiment_id is not None and
            (not isinstance(experiment_id, str) or not RECORD_ID.fullmatch(experiment_id))):
        raise ValueError("Replay restricted to one named SHA256 experiment or max 1..3 runs")
    db = home / "registry.sqlite3"
    if not db.is_file() or db.is_symlink():
        raise ValueError("No valid scientific registry for deterministic replay")
    if (home / "datasets").is_symlink():
        raise ValueError("Research raw archive path is symlinked")
    conn = sqlite3.connect("file:" + db.resolve().as_posix() + "?mode=ro", uri=True, timeout=5)
    try:
        if conn.execute("PRAGMA quick_check").fetchone() != ("ok",):
            raise ValueError("Scientific registry SQLite consistency failed")
        if experiment_id:
            rows = conn.execute(
                "SELECT id, payload, payload_sha256 FROM experiments WHERE id = ?",
                (experiment_id,),
            ).fetchall()
            if not rows:
                raise ValueError("Named experiment has never been recorded")
        else:
            rows = conn.execute(
                "SELECT id, payload, payload_sha256 FROM experiments "
                "ORDER BY recorded_at DESC, id DESC LIMIT ?",
                (max_experiments + 1,),
            ).fetchall()
    finally:
        conn.close()
    more_than_budget = len(rows) > max_experiments
    selected = rows[:max_experiments]
    outputs = []
    exact = 0
    missing = 0
    for row_id, payload, checksum in selected:
        if (not isinstance(row_id, str) or not RECORD_ID.fullmatch(row_id) or
                not isinstance(payload, str) or
                hashlib.sha256(payload.encode("utf-8")).hexdigest() != checksum):
            raise ValueError("Tampered recorded research experiment")
        record = json.loads(payload)
        if (record.get("experiment_id") != row_id or
                record.get("result_sha256") != digest({
                    k: v for k, v in record.items() if k != "result_sha256"
                }) or record.get("protocol_sha256") != digest(PROTOCOL) or
                record.get("protocol") != PROTOCOL or
                record.get("hypothesis_id") != "FF-E1A-20261010" or
                record.get("authority") != "RESEARCH_ONLY" or
                record.get("status") != "EXPLORATORY_EVALUATED_NOT_REPLICATED"):
            raise ValueError("Original recorded experimental protocol/evidence changed")

        source = record.get("data_source")
        if not isinstance(source, str):
            raise ValueError("Recorded market source missing")
        pieces = source.split(":")
        if len(pieces) != 3 or pieces[0] != "BINANCE_USDM" or pieces[1] not in ALLOWED or pieces[2] != "CLOSED_15M_BARS":
            # Reject a fake arbitrary market-source label, not a source proof.
            raise ValueError("Unapproved market source cannot be replayed")
        sha = record.get("data_sha256")
        if not isinstance(sha, str) or not RECORD_ID.fullmatch(sha):
            raise ValueError("Invalid archived market source fingerprint")
        archive = home / "datasets" / (sha + ".csv")
        if archive.is_symlink():
            raise ValueError("Unsafe raw-source archive symlink")
        if not archive.is_file():
            missing += 1
            outputs.append({
                "experimentId": row_id,
                "symbol": pieces[1],
                "status": "RAW_SOURCE_MISSING_CANNOT_REPRODUCE",
                "dataSha256": sha,
            })
            continue
        if archive.stat().st_size > 6_000_000:
            raise ValueError("Oversized raw market source archive")
        bars, actual_sha = read_bars(archive)
        if actual_sha != sha:
            raise ValueError("Immutable market input data was modified")
        replay = run_e1a(bars, data_sha256=sha, source=source)
        if (replay.get("result_sha256") != record["result_sha256"] or
                canonical(replay) != canonical(record)):
            raise ValueError("Scientific result could NOT be deterministically replayed from raw input")
        exact += 1
        outputs.append({
            "experimentId": row_id,
            "symbol": pieces[1],
            "status": "EXACT_DETERMINISTIC_LOCAL_REPLAY",
            "dataSha256": sha,
            "resultSha256": record["result_sha256"],
            "testObservations": record["samples"]["test"],
            "brierDelta": record["results"]["delta_extended_minus_baseline"],
            "scientificClassification": "EXPLORATORY_NOT_INDEPENDENTLY_REPLICATED",
        })

    return {
        "schema": "financial-frontier-replay-audit-v1",
        "status": ("NO_RECORDED_EXPERIMENTS" if not outputs
                   else "LOCAL_REPLAY_COMPLETE_ONLY" if missing == 0
                   else "PARTIAL_REPLAY_HISTORICAL_INPUT_MISSING"),
        "selectedExperimentCount": len(outputs),
        "limitReachedMayHaveMore": more_than_budget,
        "exactLocalReplays": exact,
        "missingRawArchive": missing,
        "items": outputs,
        "independentReplication": False,
        "marketSourceAuthenticityVerified": False,
        "verifiedDiscoveries": 0,
        "researchAuthority": "RESEARCH_ONLY",
        "vetoProductionAdmission": "BLOCKED",
        "warning": "Deterministic replay of the same model on the same bars is NOT independent scientific validation.",
    }
