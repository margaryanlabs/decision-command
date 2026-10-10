"""Public, reviewed scientific-ledger export for the VETO Financial Frontier page.

Explicitly invoked. No network, no trading, no direct access from Vercel to a
local SQLite DB. Exports only allowlisted, verified metadata. Researcher inputs,
raw LLM texts, local filepaths, market source URLs and credentials are excluded.
A content checksum is a tamper indicator, NOT proof of author identity.
"""
from __future__ import annotations

import hashlib
import json
import math
import os
from pathlib import Path
import sqlite3
from datetime import datetime, timezone

from .engine import canonical, digest
from .memory import compute_memory
from .evidence_audit import audit_evidence
from .public_forward import public_forward_studies

SCHEMA = "frontier-public-ledger-v1"
ALLOWED_HYPOTHESES = {
    "FF-E1-L2-20261010": {
        "titleEn": "Structural order-book resilience",
        "titleRu": "Структурная устойчивость стакана",
        "assessmentEn": "Complete historical L2 and independent outcome evidence are still missing.",
        "assessmentRu": "Полный исторический L2 и независимая проверка исходов пока отсутствуют.",
        "status": "AWAITING_SEQUENCE_COMPLETE_L2",
    },
    "FF-E1A-20261010": {
        "titleEn": "Aggressive taker-flow proxy",
        "titleRu": "Прокси агрессивного потока сделок",
        "assessmentEn": "Prior historical pilot inconclusive; provisional published E1a comparisons are not replication.",
        "assessmentRu": "Предварительный пилот неубедителен; опубликованные сравнения E1a не являются репликацией.",
        "status": "EXPLORATORY_PILOT_PREVIOUSLY_COMPLETED",
    },
}
ROLES = {"mathematical_theorist", "adversarial_scientist", "independent_replication_planner"}
PUBLIC_STUDIES = [{
    "id": "FF-P04-20261010",
    "titleEn": "BTC/ETH/SOL taker-flow diagnostic",
    "titleRu": "Диагностика taker-flow BTC/ETH/SOL",
    "publishedOn": "2026-10-10",
    "status": "REPORTED_PILOT_NOT_CANONICAL_LEDGER_RUN",
    "reportPath": "/research/financial-frontier-report-2026-10-10.md",
    "noticeEn": "Values were reported in a dated exploratory study; its original raw data hashes were not archived.",
    "noticeRu": "Числа взяты из датированного предварительного отчёта; хеши исходных данных не сохранены.",
}]


def _scan(folder: Path, *, limit=50) -> list[Path]:
    if not folder.is_dir():
        return []
    files = sorted(folder.glob("*.json"))
    if len(files) > limit:
        raise ValueError("Too many unpublished artifacts; review and batch before publication")
    for file in files:
        if not file.is_file() or file.is_symlink() or file.stat().st_size > 350_000:
            raise ValueError("Unsafe oversized/symlink scientific artifact")
    return files


def _check_float(value: object) -> float:
    if type(value) not in (int, float) or not math.isfinite(value):
        raise ValueError("Invalid nonfinite numerical research evidence")
    return float(value)


def _public_experiment(payload: dict, encoded: str, checksum: str, recorded_at: str) -> dict:
    if hashlib.sha256(encoded.encode()).hexdigest() != checksum:
        raise ValueError("Experiment ledger checksum mismatch")
    if payload.get("result_sha256") != digest({k: v for k, v in payload.items() if k != "result_sha256"}):
        raise ValueError("Experiment report checksum mismatch")
    if payload.get("authority") != "RESEARCH_ONLY" or payload.get("status") != "EXPLORATORY_EVALUATED_NOT_REPLICATED":
        raise ValueError("Unapproved experiment authority or status")
    if payload.get("hypothesis_id") != "FF-E1A-20261010":
        raise ValueError("Unknown hypothesis cannot be published without review")
    data_sha = payload.get("data_sha256")
    if not isinstance(data_sha, str) or len(data_sha) != 64 or any(x not in "0123456789abcdef" for x in data_sha):
        raise ValueError("Experiment missing valid data fingerprint")
    results = payload["results"]
    ci = results["descriptive_block_bootstrap_95pct"]
    if not isinstance(ci, list) or len(ci) != 2:
        raise ValueError("Malformed uncertainty interval")
    low, high = map(_check_float, ci)
    if low > high:
        raise ValueError("Reversed uncertainty interval")
    return {
        "id": payload["experiment_id"],
        "hypothesisId": payload["hypothesis_id"],
        "recordedAtUtc": recorded_at,
        "status": "EXPLORATORY_EVALUATED_NOT_REPLICATED",
        "brierBaseline": _check_float(results["brier_baseline"]),
        "brierExtended": _check_float(results["brier_extended"]),
        "brierDelta": _check_float(results["delta_extended_minus_baseline"]),
        "descriptiveCi": [low, high],
        "testObservations": int(payload["samples"]["test"]),
        "dataSha256": data_sha,
        "productionAdmission": "BLOCKED",
    }


def build_public_ledger(home: Path, *, generated_at_utc: str | None = None) -> dict:
    db = home / "registry.sqlite3"
    if not db.is_file() or db.is_symlink():
        raise ValueError("Real initialized research registry required; no invented runs allowed")
    conn = sqlite3.connect(f"file:{db.resolve()}?mode=ro", uri=True)
    try:
        hypotheses = []
        for hid, state in conn.execute("SELECT id, status FROM hypotheses ORDER BY id"):
            preset = ALLOWED_HYPOTHESES.get(hid)
            if preset is None or state != preset["status"]:
                raise ValueError("Unreviewed or changed scientific hypothesis cannot be public")
            hypotheses.append({"id": hid, **preset})
        if set(x["id"] for x in hypotheses) != set(ALLOWED_HYPOTHESES):
            raise ValueError("Required Project Zero hypotheses not present")
        experiments = []
        for id_, encoded, checksum, at in conn.execute(
                "SELECT id, payload, payload_sha256, recorded_at FROM experiments ORDER BY id"):
            payload = json.loads(encoded)
            if payload.get("experiment_id") != id_:
                raise ValueError("Experiment identifier mismatch")
            experiments.append(_public_experiment(payload, encoded, checksum, at))

        cycles = []
        cycle_table = bool(conn.execute(
            "SELECT 1 FROM sqlite_master WHERE type='table' AND name='scientific_cycles'").fetchone())
        if cycle_table:
            for id_, encoded, checksum, at in conn.execute(
                    "SELECT id, payload, payload_sha256, recorded_at FROM scientific_cycles ORDER BY id"):
                payload = json.loads(encoded)
                if (digest(payload) != checksum or payload.get("cycle_id") != id_ or
                    payload.get("scientific_authority") != "RESEARCH_ONLY" or
                    payload.get("production_decision") != "BLOCKED" or
                    payload.get("discoveries") != []):
                    raise ValueError("Untrusted scientific cycle cannot be published")
                linked = next((e for e in experiments if e["id"] == payload.get("experiment_id")), None)
                if linked is None or linked["hypothesisId"] != "FF-E1A-20261010":
                    raise ValueError("Missing underlying experiment for cycle")
                cycles.append({
                    "id": id_, "experimentId": linked["id"],
                    "recordedAtUtc": at,
                    "status": "EXPLORATORY_EVALUATED_NOT_REPLICATED",
                    "redTeamCompleted": "RED_TEAM" in payload.get("steps_executed", []),
                    "negativeControlsCompleted": "NEGATIVE_CONTROLS" in payload.get("steps_executed", []),
                    "productionAdmission": "BLOCKED",
                })

        questions = []
        question_table = bool(conn.execute(
            "SELECT 1 FROM sqlite_master WHERE type='table' AND name='proposed_questions'").fetchone())
        if question_table:
            for qid, parent, state in conn.execute(
                    "SELECT id, parent_cycle, status FROM proposed_questions ORDER BY id"):
                if state != "PROPOSED_UNVERIFIED_NOT_EXECUTABLE" or parent not in {c["id"] for c in cycles}:
                    raise ValueError("Untrusted queued question")
                questions.append({"id": qid, "parentCycleId": parent, "status": state})
    finally:
        conn.close()

    missions = []
    for item in _scan(home / "missions"):
        value = json.loads(item.read_text(encoding="utf-8"))
        if (value.get("payload_sha256") != digest({k: v for k, v in value.items() if k != "payload_sha256"}) or
            item.stem != value.get("mission_id") or value.get("production_gate") != "BLOCKED" or
            value.get("trading_authority") is not False or
            value.get("status") != "OFFLINE_EXPLORATORY_EVALUATED"):
            raise ValueError("Untrusted mission archive")
        results = []
        for row in value["runs"]:
            symbol = row.get("symbol")
            if symbol not in ("BTCUSDT", "ETHUSDT", "SOLUSDT") or row.get("cycle_id") not in {c["id"] for c in cycles}:
                raise ValueError("Mission references missing scientific cycle")
            ci = row.get("descriptive_ci")
            if not isinstance(ci, list) or len(ci) != 2:
                raise ValueError("Invalid mission interval")
            low, high = map(_check_float, ci)
            if low > high:
                raise ValueError("Invalid mission uncertainty")
            results.append({
                "symbol": symbol, "cycleId": row["cycle_id"],
                "brierDelta": _check_float(row["brier_delta"]),
                "descriptiveCi": [low, high],
                "status": "EXPLORATORY_NOT_INDEPENDENT_REPLICATION",
            })
        missions.append({
            "id": value["mission_id"], "status": "EXPLORATORY_NOT_INDEPENDENT_REPLICATION",
            "assets": results, "productionAdmission": "BLOCKED",
        })

    # Never export raw model response text, prompts, tokens, prices, filepaths or API keys.
    agent_activity = []
    for file in _scan(home / "agent-reviews"):
        review = json.loads(file.read_text(encoding="utf-8"))
        if review.get("sha256") != digest({k: v for k, v in review.items() if k != "sha256"}):
            raise ValueError("Tampered AI review artifact")
        if review.get("scientific_status") != "UNVERIFIED_AI_OPINIONS" or review.get("trading_authority") is not False:
            raise ValueError("Invalid AI scientific-review status")
        if review.get("cycle_id") not in {c["id"] for c in cycles}:
            raise ValueError("AI critique has no recorded parent cycle")
        for row in review.get("results", []):
            if row.get("role") not in ROLES or row.get("status") not in ("UNVERIFIED_AI_PROPOSAL", "FAILED"):
                raise ValueError("Unknown AI review role/status")
            agent_activity.append({
                "cycleId": review["cycle_id"],
                "role": row["role"],
                "status": row["status"],
                "recordedAtUtc": review["created_at_utc"],
            })
    if len(agent_activity) > 150:
        raise ValueError("Agent activity publication limit exceeded")
    # Bounded worker receipts remain RESEARCH_ONLY even after manual review.
    worker_runs = []
    allowed_worker_statuses = {"EXPLORATORY_COMPLETE_REVIEW_REQUIRED", "FAILED_CLOSED"}
    for file in _scan(home / "worker-runs"):
        receipt = json.loads(file.read_text(encoding="utf-8"))
        if (receipt.get("sha256") != digest({k: v for k, v in receipt.items() if k != "sha256"}) or
                file.stem != receipt.get("runId") or
                receipt.get("schema") != "financial-frontier-research-worker-v0.6" or
                receipt.get("status") not in allowed_worker_statuses or
                receipt.get("tradingAuthority") != "BLOCKED" or
                receipt.get("researchAuthority") != "RESEARCH_ONLY" or
                receipt.get("scientificDiscoveries") != [] or
                receipt.get("publicPublication") != "MANUAL_APPROVAL_REQUIRED_NOT_PERFORMED"):
            raise ValueError("Unsafe/tampered worker research record")
        calls = receipt.get("callsUsed", {})
        if (calls.get("llm") != 0 or calls.get("trade") != 0 or
                type(calls.get("http")) is not int or not 0 <= calls["http"] <= 3):
            raise ValueError("Worker research exceeded spending/authority limits")
        items = receipt.get("acquired")
        if not isinstance(items, list) or len(items) > 3:
            raise ValueError("Invalid worker acquisition metadata")
        symbols = receipt.get("assetsRequested")
        if (not isinstance(symbols, list) or not 1 <= len(symbols) <= 3 or
                len(set(symbols)) != len(symbols) or
                any(symbol not in ("BTCUSDT", "ETHUSDT", "SOLUSDT") for symbol in symbols)):
            raise ValueError("Unexpected worker asset set")
        is_complete = receipt["status"] == "EXPLORATORY_COMPLETE_REVIEW_REQUIRED"
        linked_mission = receipt.get("missionId")
        if is_complete and linked_mission not in {m["id"] for m in missions}:
            raise ValueError("Completed worker refers to missing scientific mission")
        if not is_complete and linked_mission is not None:
            raise ValueError("Failed worker cannot claim completed mission")
        worker_runs.append({
            "id": receipt["runId"],
            "status": receipt["status"],
            "startedAtUtc": receipt["startedAtUtc"],
            "finishedAtUtc": receipt["finishedAtUtc"],
            "assets": symbols,
            "validatedAcquisitions": len(items),
            "missionId": linked_mission,
            "evidenceSha256": receipt["sha256"],
            "publicationAuthority": "MANUALLY_REVIEWED_METADATA_NOT_A_LIVE_FEED",
        })
    # Scientific continuity is published ONLY when an actual content-addressed
    # research memory file exists and recomputes from the reviewed mission set.
    memory_summary = None
    folder = home / "scientific-memory"
    saved = _scan(folder)
    if saved:
        fresh = compute_memory(home)
        exact_file = folder / (fresh["memorySha256"] + ".json")
        if not exact_file.is_file() or exact_file.is_symlink():
            raise ValueError("Scientific memory does not match current archived missions")
        if json.loads(exact_file.read_text(encoding="utf-8")) != fresh:
            raise ValueError("Scientific memory tampered or stale")
        if len(saved) > 50:
            raise ValueError("Excessive archived memory")
        if set(fresh["includedMissionIds"]) != {row["id"] for row in missions}:
            raise ValueError("Memory mission lineage inconsistent with public ledger")
        if fresh["includedMissionIds"]:
            memory_summary = {
                "id": fresh["memorySha256"],
                "status": "EXPLORATORY_CONTINUITY_ONLY",
                "missionCount": len(fresh["includedMissionIds"]),
                "assets": [{
                    "symbol": row["symbol"],
                    "missionCount": row["missionCount"],
                    "totalObservedBars": row["totalObservedBars"],
                    "uniqueTimeBars": row["uniqueTimeBars"],
                    "latestOverlapFraction": row["latestOverlapFraction"],
                    "mixedDeltaSigns": row["mixedDeltaSigns"],
                    "latestBrierDelta": row["latestBrierDelta"],
                } for row in fresh["assetMemory"]],
                "highOverlapObservations": fresh["qualityFlags"]["highOverlapObservations"],
                "fullyOverlappingRetests": fresh["qualityFlags"]["fullyOverlappingRetests"],
                "proposedQuestions": [{
                    "id": q["id"], "status": q["status"],
                    "titleEn": q["questionEn"], "titleRu": q["questionRu"],
                } for q in fresh["nextResearchQuestions"]],
                "independentReplication": False,
                "verifiedDiscoveries": 0,
                "productionAdmission": "BLOCKED",
            }
    for worker_run in worker_runs:
        record_file = home / "worker-runs" / (worker_run["id"] + ".json")
        record = json.loads(record_file.read_text(encoding="utf-8"))
        pinned = record.get("scientificMemorySha256")
        if pinned is not None:
            if (not isinstance(pinned, str) or
                    not (home / "scientific-memory" / (pinned + ".json")).is_file()):
                raise ValueError("Worker receipt refers to missing scientific memory")
        if worker_run["status"] == "EXPLORATORY_COMPLETE_REVIEW_REQUIRED" and pinned and memory_summary is None:
            raise ValueError("Completed worker memory cannot be published without scientific continuity")
    audit = audit_evidence(home)
    integrity_assessment = {
        "status": "LOCAL_EVIDENCE_CHAIN_VALIDATED_EXPLORATORY_ONLY",
        "auditedSqliteExperiments": audit["sqliteExperiments"],
        "auditedScientificCycles": audit["sqliteScientificCycles"],
        "auditedMissions": audit["verifiedLocalMissions"],
        "sourceFingerprintCount": audit["missionSourceFingerprints"],
        "availableRawSourceFingerprints": audit["availableRawSourceFingerprints"],
        "missingRawSourceFingerprints": audit["missingRawSourceFingerprints"],
        "fullHistoricalReplayAvailable": audit["fullHistoricalReplayAvailable"],
        "marketSourceAuthenticityVerified": False,
        "independentReplication": False,
        "tradeAuthority": "BLOCKED",
    }
    forward_studies = public_forward_studies(home)
    generated_at_utc = generated_at_utc or datetime.now(timezone.utc).isoformat()
    stamp = datetime.fromisoformat(generated_at_utc.replace("Z", "+00:00"))
    if stamp.tzinfo is None:
        raise ValueError("Publication timestamp must include UTC timezone")
    output = {
        "schemaVersion": SCHEMA,
        "generatedAtUtc": stamp.astimezone(timezone.utc).isoformat().replace("+00:00", "Z"),
        "publicationMode": "REVIEWED_LOCAL_LEDGER_EXPORT",
        "feedStatus": "STATIC_REVIEWED_SNAPSHOT_NOT_LIVE",
        "tradeAuthority": "BLOCKED",
        "verifiedDiscoveries": 0,
        "hypotheses": hypotheses,
        "experiments": experiments,
        "cycles": cycles,
        "missions": missions,
        "questions": questions,
        "agentActivity": agent_activity,
        "workerRuns": worker_runs,
        "memorySummary": memory_summary,
        "integrityAssessment": integrity_assessment,
        "forwardStudies": forward_studies,
        "reportedStudies": PUBLIC_STUDIES,
        "noticeEn": "Only explicitly reviewed recorded evidence. No active background monitoring, independent replication or financial edge established.",
        "noticeRu": "Только проверенные опубликованные записи. Нет фонового мониторинга, независимой репликации или доказанного торгового преимущества.",
    }
    # Hash the *exact serialized file bytes* with the checksum value replaced by
    # 64 zeroes. This avoids Python-vs-JavaScript differences in float formatting
    # or Unicode key ordering when browsers independently validate publication.
    output["snapshotSha256"] = "0" * 64
    serialized = json.dumps(output, sort_keys=True, indent=2, ensure_ascii=False) + "\n"
    output["snapshotSha256"] = hashlib.sha256(serialized.encode("utf-8")).hexdigest()
    return output


def publish_public_ledger(home: Path, output: Path, *, approve: bool) -> dict:
    if not approve:
        raise ValueError("Publication requires explicit --approve-publication")
    publication = build_public_ledger(home)
    target = output.resolve()
    # Explicit file destination; no uploading or deployment takes place here.
    target.parent.mkdir(parents=True, exist_ok=True)
    temp = target.with_suffix(".tmp")
    try:
        temp.write_text(json.dumps(publication, sort_keys=True, indent=2, ensure_ascii=False) + "\n",
                        encoding="utf-8")
        os.replace(temp, target)
    finally:
        temp.unlink(missing_ok=True)
    return {
        "status": "LOCAL_FILE_WRITTEN_REVIEW_BEFORE_GIT_COMMIT",
        "output": str(target), "snapshot_sha256": publication["snapshotSha256"],
        "experiments": len(publication["experiments"]),
        "cycles": len(publication["cycles"]),
        "missions": len(publication["missions"]),
        "ai_reviews_metadata": len(publication["agentActivity"]),
        "production_admission": "BLOCKED",
    }
