"""Offline evidence chain verifier for Financial Frontier Project Zero v0.9.

Separates local file/SQLite integrity from actual scientific confirmation.
Never treats a digest as Binance authenticity or a repeat as replication.
Does not use network, write files, publish or grant trading authority.
"""
from __future__ import annotations

from datetime import datetime
import hashlib
import json
from pathlib import Path
import sqlite3

from .engine import digest, read_bars

ALLOWED_SYMBOLS = ("BTCUSDT", "ETHUSDT", "SOLUSDT")
_MAX_FILES = 100
_MAX_BYTES = 400_000


def _files(folder: Path):
    if not folder.exists():
        return []
    if not folder.is_dir() or folder.is_symlink():
        raise ValueError("Invalid research evidence directory")
    files = sorted(folder.glob("*.json"))
    if len(files) > _MAX_FILES:
        raise ValueError("Evidence audit file budget exceeded")
    if any(f.is_symlink() or not f.is_file() or f.stat().st_size > _MAX_BYTES for f in files):
        raise ValueError("Invalid or oversized evidence artifact")
    return files


def _json(file: Path) -> dict:
    value = json.loads(file.read_text(encoding="utf-8"))
    if not isinstance(value, dict):
        raise ValueError("Evidence record must be an object")
    return value


def _verify_digest(payload: dict, *, field: str, label: str):
    given = payload.get(field)
    if (not isinstance(given, str) or len(given) != 64 or
            given != digest({k: v for k, v in payload.items() if k != field})):
        raise ValueError(f"{label} evidence hash mismatch")


def _db_audit(home: Path) -> tuple[set[str], set[str], int]:
    db = home / "registry.sqlite3"
    if not db.exists() or not db.is_file() or db.is_symlink():
        raise ValueError("Missing local research registry")
    con = sqlite3.connect(f"file:{db.resolve()}?mode=ro", uri=True, timeout=5)
    try:
        result = con.execute("PRAGMA quick_check").fetchone()
        if not result or result[0] != "ok":
            raise ValueError("Research registry failed SQLite integrity check")
        tables = {row[0] for row in con.execute('SELECT name FROM sqlite_master WHERE type="table"')}
        if not {"hypotheses", "experiments"}.issubset(tables):
            raise ValueError("Missing core scientific ledger tables")
        hypothesis_count = con.execute("SELECT count(*) FROM hypotheses").fetchone()[0]
        if hypothesis_count < 2:
            raise ValueError("Missing preregistered E1/E1a science hypotheses")
        experiments = set()
        for row_id, encoded, checksum in con.execute("SELECT id, payload, payload_sha256 FROM experiments"):
            if (not isinstance(checksum, str) or
                    hashlib.sha256(encoded.encode("utf-8")).hexdigest() != checksum):
                raise ValueError("SQLite experiment payload checksum mismatch")
            record = json.loads(encoded)
            _verify_digest(record, field="result_sha256", label="Experiment")
            if (record.get("experiment_id") != row_id or
                    record.get("authority") != "RESEARCH_ONLY" or
                    record.get("status") != "EXPLORATORY_EVALUATED_NOT_REPLICATED"):
                raise ValueError("Unapproved SQLite experiment identity/authority")
            experiments.add(row_id)
        cycles = set()
        if "scientific_cycles" in tables:
            for row_id, encoded, checksum in con.execute("SELECT id, payload, payload_sha256 FROM scientific_cycles"):
                data = json.loads(encoded)
                if (digest(data) != checksum or data.get("cycle_id") != row_id or
                        data.get("experiment_id") not in experiments or
                        data.get("scientific_authority") != "RESEARCH_ONLY" or
                        data.get("discoveries") != [] or data.get("production_decision") != "BLOCKED"):
                    raise ValueError("Scientific cycle broken evidence chain")
                cycles.add(row_id)
        return experiments, cycles, hypothesis_count
    finally:
        con.close()


def audit_evidence(home: Path) -> dict:
    """Report what can REALLY be verified offline; abort on broken provenance.

    Missing historical raw CSVs are explicitly counted as incomplete replay
    coverage rather than inventing recovered historical market observations.
    """
    if not home.is_dir() or home.is_symlink():
        raise ValueError("Research evidence home missing or symlinked")
    experiments, cycles, hypotheses = _db_audit(home)
    mission_ids = set()
    mission_data_fingerprints = set()
    for f in _files(home / "missions"):
        m = _json(f)
        _verify_digest(m, field="payload_sha256", label="Mission")
        if (f.stem != m.get("mission_id") or m.get("mission_id") != digest(m.get("identity")) or
                m.get("status") != "OFFLINE_EXPLORATORY_EVALUATED" or
                m.get("trading_authority") is not False or m.get("production_gate") != "BLOCKED" or
                m.get("cross_asset_diagnostics", {}).get("scientific_discoveries") != []):
            raise ValueError("Mission scientific identity/authority mismatch")
        runs = m.get("runs")
        if not isinstance(runs, list) or not 1 <= len(runs) <= 3:
            raise ValueError("Invalid mission evidence count")
        for row in runs:
            if (row.get("symbol") not in ALLOWED_SYMBOLS or
                    row.get("cycle_id") not in cycles or
                    row.get("approval") != "RESEARCH_ONLY_NOT_FOR_VETO"):
                raise ValueError("Mission references an unverified scientific cycle")
            sha = row.get("data_sha256")
            if not isinstance(sha, str) or len(sha) != 64:
                raise ValueError("Mission missing archived data fingerprint")
            mission_data_fingerprints.add(sha)
        mission_ids.add(m["mission_id"])

    memory_files = _files(home / "scientific-memory")
    memory_ids = set()
    for f in memory_files:
        m = _json(f)
        _verify_digest(m, field="memorySha256", label="Scientific memory")
        if (f.stem != m["memorySha256"] or
                m.get("productionAdmission") != "BLOCKED" or
                m.get("independentReplication") is not False or
                m.get("scientificDiscoveries") != [] or
                not set(m.get("includedMissionIds", [])).issubset(mission_ids)):
            raise ValueError("Scientific memory claim/mission lineage mismatch")
        memory_ids.add(f.stem)

    worker_count = 0
    completed_workers = 0
    for f in _files(home / "worker-runs"):
        w = _json(f)
        _verify_digest(w, field="sha256", label="Worker")
        status = w.get("status")
        if (w.get("runId") != f.stem or status not in (
                "FAILED_CLOSED", "EXPLORATORY_COMPLETE_REVIEW_REQUIRED") or
                w.get("tradingAuthority") != "BLOCKED" or
                w.get("researchAuthority") != "RESEARCH_ONLY" or
                w.get("scientificDiscoveries") != [] or
                w.get("publicPublication") != "MANUAL_APPROVAL_REQUIRED_NOT_PERFORMED"):
            raise ValueError("Worker asserted unverified publication/scientific authority")
        if w.get("scientificMemorySha256") is not None and w["scientificMemorySha256"] not in memory_ids:
            raise ValueError("Worker scientific memory checksum not archived")
        if status == "EXPLORATORY_COMPLETE_REVIEW_REQUIRED":
            if (w.get("missionId") not in mission_ids or
                    not w.get("scientificMemorySha256")):
                raise ValueError("Completed worker lacks its scientific mission/memory")
            completed_workers += 1
        elif w.get("missionId") is not None:
            raise ValueError("Failed worker must not report complete scientific mission")
        worker_count += 1

    payload_matches = set()
    for sym in ALLOWED_SYMBOLS:
        csvfile = home / f"binance_futures_{sym}_15m.csv"
        receiptfile = home / f"binance_futures_{sym}_15m.receipt.json"
        if csvfile.exists() != receiptfile.exists():
            raise ValueError("Market CSV/receipt must be present together")
        if not csvfile.exists():
            continue
        if csvfile.is_symlink() or receiptfile.is_symlink():
            raise ValueError("Untrusted market data symlink")
        bars, sha = read_bars(csvfile)
        receipt = _json(receiptfile)
        if (receipt.get("venue") != "BINANCE_USDM" or receipt.get("symbol") != sym or
                receipt.get("csv") != csvfile.name or receipt.get("csv_sha256") != sha or
                not isinstance(receipt.get("acquired_at_utc"), str)):
            raise ValueError("Market data acquisition receipt corrupted or mismatched")
        acquired = datetime.fromisoformat(receipt["acquired_at_utc"].replace("Z", "+00:00"))
        if acquired.tzinfo is None or acquired.timestamp() * 1000 < bars[-1].open_ms + 900_000:
            raise ValueError("Market source contains a not-yet-closed candle")
        payload_matches.add(sha)

    saved = home / "datasets"
    if saved.exists():
        if saved.is_symlink() or not saved.is_dir():
            raise ValueError("Untrusted immutable source archive directory")
        files = list(saved.glob("*.csv"))
        if len(files) > 180:
            raise ValueError("Immutable source archive capacity exceeded")
        for archive in files:
            if (archive.is_symlink() or not archive.is_file() or
                    len(archive.stem) != 64 or
                    archive.stat().st_size > 6_000_000):
                raise ValueError("Invalid saved market source archive")
            _, sha = read_bars(archive)
            if archive.stem != sha:
                raise ValueError("Archived raw data fingerprint mismatch")
            payload_matches.add(sha)

    coverage = len(mission_data_fingerprints & payload_matches)
    missing = len(mission_data_fingerprints - payload_matches)
    return {
        "status": "LOCAL_EVIDENCE_CHAIN_VALIDATED_EXPLORATORY_ONLY",
        "authority": "RESEARCH_ONLY",
        "productionAdmission": "BLOCKED",
        "scientificDiscoveries": 0,
        "independentReplication": False,
        "confirmedMarketEdge": False,
        "sqliteHypotheses": hypotheses,
        "sqliteExperiments": len(experiments),
        "sqliteScientificCycles": len(cycles),
        "verifiedLocalMissions": len(mission_ids),
        "scientificMemorySnapshots": len(memory_ids),
        "archivedWorkerAttempts": worker_count,
        "archivedCompletedWorkers": completed_workers,
        "missionSourceFingerprints": len(mission_data_fingerprints),
        "availableRawSourceFingerprints": coverage,
        "missingRawSourceFingerprints": missing,
        "fullHistoricalReplayAvailable": missing == 0,
        "marketSourceAuthenticityVerified": False,
        "warnings": ([
            "Original raw market CSVs for some prior missions are no longer archived: repeatable local replay is incomplete."
        ] if missing else []) + [
            "Local hashes are not exchange signatures; no scientific novelty, independent replication or trading edge is established."
        ],
    }
