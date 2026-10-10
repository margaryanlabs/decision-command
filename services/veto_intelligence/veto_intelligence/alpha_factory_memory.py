"""Alpha Factory research memory: private Postgres receipts, no trading authority.

The caller must explicitly provision VETO_ALPHA_RESEARCH_DATABASE_URL (server only).
This never writes to existing VETO intelligence, governance, capital, or bot tables.
The database trigger serializes writes by stream and hashes each new receipt.
"""
from __future__ import annotations

import argparse
import asyncio
import hashlib
import json
import os
import re
from dataclasses import dataclass
from typing import Any, Mapping

import asyncpg


async def open_connection(dsn: str):
    # A single bounded connection; never touches the continuously running VETO worker pool.
    return await asyncpg.connect(dsn, statement_cache_size=0, timeout=15.0)

VERSION = "alpha-factory-research-memory-v1"
STREAM = "alpha-factory.btcusd.1h"
ALLOWED_KINDS = {
    "LAB_INITIALIZED", "HYPOTHESIS_PROPOSED", "DATASET_OBSERVED",
    "EXPERIMENT_REPORTED", "NEGATIVE_CONTROL", "ADVERSARIAL_REVIEW",
    "FORWARD_REFERENCE", "FORWARD_OUTCOME", "FALSIFICATION",
    "SOURCE_UNAVAILABLE", "REPLICATION_REVIEW",
}
_SHA = re.compile(r"^[a-f0-9]{64}$")
_SAFE = re.compile(r"^[a-z0-9][a-z0-9._:-]{2,90}$")


@dataclass(frozen=True, slots=True)
class ResearchReceipt:
    stream_id: str
    idempotency_key: str
    kind: str
    hypothesis_id: str
    dataset_sha256: str | None
    payload: dict[str, Any]

    def validate(self) -> None:
        if not _SAFE.fullmatch(self.stream_id):
            raise ValueError("Invalid research stream")
        if not re.fullmatch(r"[A-Za-z0-9_.:-]{12,160}", self.idempotency_key):
            raise ValueError("Invalid research receipt identity")
        if self.kind not in ALLOWED_KINDS:
            raise ValueError("Unknown research event kind")
        if not isinstance(self.hypothesis_id, str) or not 3 <= len(self.hypothesis_id) <= 128:
            raise ValueError("Missing hypothesis reference")
        if self.dataset_sha256 is not None and not _SHA.fullmatch(self.dataset_sha256):
            raise ValueError("Invalid immutable dataset fingerprint")
        if not isinstance(self.payload, dict):
            raise ValueError("Evidence payload must be a JSON object")
        payload = json.dumps(self.payload, sort_keys=True, separators=(",", ":"), allow_nan=False)
        if len(payload.encode("utf-8")) > 65536:
            raise ValueError("Research event over 64 KiB")


def report_receipt(report: Mapping[str, Any]) -> ResearchReceipt:
    """Accept only the known, explicitly non-authoritative public-data format.

    Input reports are still UNSIGNED and marked USER_SUPPLIED_NOT_REPLICATED.
    JSON evidence must never be interpreted as an execution permission.
    """
    if (not isinstance(report, dict) or
        report.get("protocolVersion") != "alpha-factory-observed-snapshot-v1" or
        report.get("dataSource") != "KRAKEN_PUBLIC_SPOT_XBTUSD_1H" or
        report.get("researchState") != "EXPLORATORY_NOT_VALIDATED" or
        report.get("permission") != "RESEARCH_ONLY" or
        report.get("capitalPermission") != "NONE" or
        report.get("executionPermission") != "NONE" or
        report.get("proposedModelPromotion") != "BLOCKED" or
        report.get("paperTradingStatus") != "NOT_RUNNING"):
        raise ValueError("Unsupported or authoritative Alpha Factory report")
    prov = report.get("dataProvenance")
    experiment = report.get("experiment")
    if not isinstance(prov, dict) or not isinstance(experiment, dict):
        raise ValueError("Missing dataset provenance or experiment")
    dataset_hash = prov.get("datasetSha256")
    if not isinstance(dataset_hash, str) or not _SHA.fullmatch(dataset_hash):
        raise ValueError("Invalid dataset fingerprint")
    if prov.get("lastCandleExcluded") is not True:
        raise ValueError("Report includes uncommitted candle")
    if not isinstance(prov.get("candles"), int) or not 300 <= prov["candles"] <= 720:
        raise ValueError("Invalid observation window")
    if experiment.get("source") != "USER_CSV":
        # V0.2 runner intentionally labels validated Kraken-sourced candles
        # as USER_CSV for the fixed offline evaluation engine.
        raise ValueError("Unexpected experiment source version")
    if experiment.get("datasetRows") != prov["candles"]:
        raise ValueError("Experiment/dataset mismatch")
    entries = experiment.get("strategies")
    if not isinstance(entries, list) or len(entries) != 9:
        raise ValueError("Expected exactly nine locked research candidates")
    if experiment.get("sealedHoldoutBars", 0) <= 0:
        raise ValueError("No sealed research holdout")
    grid = report.get("evolution")
    grid_summary = None
    if grid is not None:
        if not isinstance(grid, dict) or (
            grid.get("protocol") != "alpha-factory-grid-development-selection-v0.4" or
            grid.get("authority") != "RESEARCH_ONLY" or
            grid.get("candidateCount") != 156 or
            grid.get("screenedOnlyOn") != "DEVELOPMENT" or
            grid.get("validationUse") != "DESCRIPTIVE_REPORT_AFTER_SELECTION" or
            grid.get("holdoutUse") != "UNOPENED" or
            grid.get("assessment") != "EXPLORATORY_GRID_SEARCH_NOT_CONFIRMED_ALPHA" or
            grid.get("dataRows") != prov["candles"]
        ):
            raise ValueError("Invalid or authoritative strategy evolution report")
        split = grid.get("split")
        selected = grid.get("shortlisted")
        if (not isinstance(split, dict) or
            split.get("developmentEndExclusive") != experiment.get("developmentBars") or
            split.get("validationEndExclusive") !=
                experiment.get("developmentBars", 0) + experiment.get("validationBars", 0) or
            split.get("sealedHoldoutBars") != experiment.get("sealedHoldoutBars") or
            not isinstance(selected, list) or len(selected) > 6 or
            grid.get("selectedCount") != len(selected)):
            raise ValueError("Evolution selection/holdout mismatch")
        chosen_ids = set()
        selected_summary = []
        for s in selected:
            if not isinstance(s, dict) or not isinstance(s.get("spec"), dict):
                raise ValueError("Invalid selected strategy")
            sid = s["spec"].get("id")
            if (not isinstance(sid, str) or not sid.startswith("GRID-") or
                len(sid) > 100 or sid in chosen_ids or
                s.get("status") != "EXPLORATORY_ONLY_NO_ADMISSION"):
                raise ValueError("Unapproved or repeated grid candidate")
            chosen_ids.add(sid)
            for field in ("developmentReturnPct", "validationReturnPct",
                          "validationDrawdownPct", "developmentEntries"):
                n = s.get(field)
                if isinstance(n, bool) or not isinstance(n, (float, int)) or not -1e9 < n < 1e9:
                    raise ValueError("Nonfinite or unreasonable grid research metric")
            selected_summary.append({
                "id": sid,
                "development_return_pct": s["developmentReturnPct"],
                "validation_return_pct": s["validationReturnPct"],
                "validation_drawdown_pct": s["validationDrawdownPct"],
                "development_entries": s["developmentEntries"],
            })
        grid_summary = {
            "protocol": grid["protocol"],
            "prespecified_variants": 156,
            "selected_count": len(selected_summary),
            "development_screen_only": True,
            "final_holdout_scored": False,
            "shortlist": selected_summary,
            "evidence_status": "UNSIGNED_EXPLORATORY_RESEARCH_ONLY",
            "no_model_promotion": True,
        }

    # Avoid storing arbitrarily large downloaded curves in the long-term DB.
    safe_summary = {
        "protocol": report["protocolVersion"],
        "dataset_source": report["dataSource"],
        "dataset_sha256": dataset_hash,
        "observation_at": prov.get("observedAt"),
        "last_closed_at": prov.get("lastClosedAt"),
        "rows": prov["candles"],
        "development_bars": experiment.get("developmentBars"),
        "validation_bars": experiment.get("validationBars"),
        "sealed_holdout_bars": experiment.get("sealedHoldoutBars"),
        "turnover_cost_bps": experiment.get("allInTurnoverCostBps"),
        "evolution": grid_summary,
        "models": [
            {
                "id": item.get("spec", {}).get("id") if isinstance(item, dict) and isinstance(item.get("spec"), dict) else None,
                "validation_return_pct": item.get("validationReturnPct") if isinstance(item, dict) else None,
                "max_drawdown_pct": item.get("maxDrawdownPct") if isinstance(item, dict) else None,
                "state": item.get("state") if isinstance(item, dict) else None,
            } for item in entries
        ],
        "authority": "RESEARCH_ONLY",
        "source_authentication": "UNSIGNED_JSON_SUBMISSION_NOT_EXCHANGE_ATTESTED",
        "scientific_state": "EXPLORATORY_NOT_REPLICATED",
        "promotable": False,
        "executable": False,
    }
    full_hash = hashlib.sha256(
        json.dumps(report, sort_keys=True, separators=(",", ":"), allow_nan=False).encode("utf-8")
    ).hexdigest()
    identity = "AF-REPORT-" + full_hash
    item = ResearchReceipt(
        stream_id=STREAM,
        idempotency_key=identity,
        kind="EXPERIMENT_REPORTED",
        hypothesis_id="AF-FIXED-NINE-PARAMETERS",
        dataset_sha256=dataset_hash,
        payload={**safe_summary, "untrusted_submission_sha256": full_hash},
    )
    item.validate()
    return item


async def append_receipt(connection: Any, receipt: ResearchReceipt) -> dict[str, Any]:
    receipt.validate()
    row = await connection.fetchrow(
        """insert into veto.alpha_factory_research_memory
        (stream_id,sequence_number,idempotency_key,event_kind,hypothesis_id,
         dataset_sha256,payload,prev_sha256,row_sha256)
        values($1,1,$2,$3,$4,$5,$6::jsonb,repeat('0',64),repeat('0',64))
        on conflict(stream_id,idempotency_key) do nothing
        returning event_id,stream_id,sequence_number,event_kind,row_sha256,observed_at""",
        receipt.stream_id, receipt.idempotency_key, receipt.kind,
        receipt.hypothesis_id, receipt.dataset_sha256,
        json.dumps(receipt.payload, separators=(",", ":"), allow_nan=False),
    )
    if row is None:
        existing = await connection.fetchrow(
            """select event_id,stream_id,sequence_number,event_kind,row_sha256,observed_at,
                      hypothesis_id,dataset_sha256,payload
               from veto.alpha_factory_research_memory
               where stream_id=$1 and idempotency_key=$2""",
            receipt.stream_id, receipt.idempotency_key,
        )
        if existing is None:
            raise ValueError("Idempotency collision or missing persisted research receipt")
        stored_payload = existing["payload"]
        if isinstance(stored_payload, str):
            stored_payload = json.loads(stored_payload)
        if (existing["event_kind"] != receipt.kind or
            existing["hypothesis_id"] != receipt.hypothesis_id or
            existing["dataset_sha256"] != receipt.dataset_sha256 or
            stored_payload != receipt.payload):
            raise ValueError("Idempotency collision or altered persisted research record")
        return {**dict(existing), "payload": None, "inserted": False}
    return {**dict(row), "inserted": True}


async def verify_receipts(connection: Any, stream_id: str) -> dict[str, Any]:
    if not _SAFE.fullmatch(stream_id):
        raise ValueError("Invalid stream ID")
    rows = await connection.fetch(
        """select event_id,sequence_number,prev_sha256,row_sha256,
                  pg_catalog.encode(extensions.digest(
                    pg_catalog.convert_to(pg_catalog.jsonb_build_array(
                      'alpha-factory-research-memory-v1',
                      stream_id,sequence_number,idempotency_key,
                      event_kind,hypothesis_id,dataset_sha256,payload,prev_sha256
                    )::text, 'UTF8'), 'sha256'
                  ), 'hex') as independently_computed_sha256
             from veto.alpha_factory_research_memory
             where stream_id=$1 order by sequence_number""",
        stream_id,
    )
    previous = "0" * 64
    for seq, row in enumerate(rows, 1):
        if (row["sequence_number"] != seq or
            row["prev_sha256"] != previous or
            row["row_sha256"] != row["independently_computed_sha256"]):
            raise ValueError(f"Research memory chain verification failed at sequence {seq}")
        previous = row["row_sha256"]
    return {
        "stream_id": stream_id,
        "records": len(rows),
        "chain": "VERIFIED" if rows else "EMPTY",
        "latest_sha256": previous if rows else None,
        "execution_authority": "NONE",
    }


async def run_cli(dsn: str, *, report_path: str | None, verify_stream: str) -> dict[str, Any]:
    connection = await open_connection(dsn)
    try:
        if report_path is not None:
            # The file is operator-supplied: parsed JSON never executes code.
            with open(report_path, encoding="utf8") as file:
                report = json.load(file, parse_constant=lambda _: (_ for _ in ()).throw(ValueError("Nonfinite JSON")))
            item = report_receipt(report)
            inserted = await append_receipt(connection, item)
            return {"append": inserted, "verification": await verify_receipts(connection, item.stream_id)}
        return await verify_receipts(connection, verify_stream)
    finally:
        await connection.close()


def main() -> None:
    parser = argparse.ArgumentParser(description="Research-only Alpha Factory Postgres memory")
    parser.add_argument("--report", default=None, help="Local alpha-factory research-report.json to append")
    parser.add_argument("--verify-stream", default=STREAM, help="Verify one deterministic research chain")
    args = parser.parse_args()
    dsn = os.environ.get("VETO_ALPHA_RESEARCH_DATABASE_URL")
    if not dsn:
        parser.error("VETO_ALPHA_RESEARCH_DATABASE_URL required; no network or DB write attempted")
    result = asyncio.run(run_cli(dsn, report_path=args.report, verify_stream=args.verify_stream))
    print(json.dumps(result, default=str, sort_keys=True))


if __name__ == "__main__":
    main()
