"""Read-only catalog bridge: existing VETO research evidence → Alpha Factory memory.

Inventory only. This NEVER imports trade signals, models, capital controls,
profit claims, or arbitrary research SQL into Alpha Factory.

Each snapshot identifies the current DB state by frozen aggregate counters,
last-event watermarks and an immutable data-manifest fingerprint. The ~9k
backtest rows are often overlapping replay windows: their count does NOT
represent independent experiments or returns.
"""
from __future__ import annotations

import asyncio
from datetime import datetime, timezone
import hashlib
import json
import os
from typing import Any

import asyncpg

from .alpha_factory_memory import ResearchReceipt, append_receipt, verify_receipts, open_connection

CATALOG_VERSION = "veto-existing-research-catalog-v1"
CATALOG_STREAM = "alpha-factory.veto-dataset-catalog"
CATALOG_HYPOTHESIS = "AF-VETO-EXISTING-EVIDENCE-CATALOG"

# One bounded, fixed query; no user-selected table or dynamic SQL.
# The query yields ONE row and never materializes private individual
# decisions, feature vectors, account IDs or research params.
CATALOG_QUERY = """
select
  (select count(*)::bigint from veto.backtest_runs) as backtest_runs,
  (select count(*)::bigint from veto.backtest_runs where status='completed') as completed_backtests,
  (select max(created_at) from veto.backtest_runs) as most_recent_backtest_at,
  (select count(*)::bigint from veto.backtest_runs where model_version='admission-v0.2') as admission_v02_rows,
  (select count(*)::bigint from veto.backtest_runs where model_version='admission-v0.3-empirical-edge') as admission_v03_rows,
  (select count(*)::bigint from veto.research_candidates) as research_candidates,
  (select count(*)::bigint from veto.research_candidates where status='RESEARCH_HOLD') as held_candidates,
  (select count(*)::bigint from veto.research_candidates where status='RESEARCH_ELIGIBLE') as research_eligible_candidates,
  (select count(*)::bigint from veto.experiment_registry) as experiment_registry_rows,
  (select count(*)::bigint from veto.research_snapshots) as research_snapshots,
  (select count(*)::bigint from veto.paper_execution_fills) as modeled_paper_fills,
  (select count(*)::bigint from veto.shadow_enrollments) as shadow_enrollments
"""

COUNT_FIELDS = (
    "backtest_runs", "completed_backtests", "admission_v02_rows",
    "admission_v03_rows", "research_candidates", "held_candidates",
    "research_eligible_candidates", "experiment_registry_rows",
    "research_snapshots", "modeled_paper_fills", "shadow_enrollments"
)


def canonical(value: Any) -> bytes:
    return json.dumps(
        value, ensure_ascii=True, sort_keys=True, separators=(",", ":"), allow_nan=False
    ).encode("utf-8")


def snapshot_receipt(raw: dict[str, Any]) -> ResearchReceipt:
    """Convert an operator-queried aggregate row into a non-promotable receipt."""
    if not isinstance(raw, dict) or any(k not in raw for k in COUNT_FIELDS):
        raise ValueError("Missing VETO research inventory counters")
    counts = {}
    for name in COUNT_FIELDS:
        value = raw[name]
        if type(value) is not int or not 0 <= value <= 100_000_000_000:
            raise ValueError("Invalid dataset count: " + name)
        counts[name] = value
    if (counts["completed_backtests"] > counts["backtest_runs"] or
        counts["admission_v02_rows"] + counts["admission_v03_rows"] > counts["backtest_runs"] or
        counts["held_candidates"] + counts["research_eligible_candidates"] > counts["research_candidates"]):
        raise ValueError("Dataset counts contradict each other")
    timestamp = raw.get("most_recent_backtest_at")
    if timestamp is not None:
        if not isinstance(timestamp, datetime) or timestamp.tzinfo is None:
            raise ValueError("Research watermark must be timezone-aware")
        watermark = timestamp.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")
    else:
        watermark = None
    stable = {
        "protocol": CATALOG_VERSION,
        "source_table_groups": [
            "veto.backtest_runs", "veto.research_candidates",
            "veto.experiment_registry", "veto.research_snapshots",
            "veto.paper_execution_fills", "veto.shadow_enrollments",
        ],
        "watermark": watermark,
        "counts": counts,
    }
    fingerprint = hashlib.sha256(canonical(stable)).hexdigest()
    event = ResearchReceipt(
        stream_id=CATALOG_STREAM,
        idempotency_key="AF-VETO-CATALOG-" + fingerprint,
        kind="DATASET_OBSERVED",
        hypothesis_id=CATALOG_HYPOTHESIS,
        # This is a SHA of the *aggregate manifest*, not a bar-level
        # dataset digest. Do NOT label it as immutable market data!
        dataset_sha256=None,
        payload={
            **stable,
            "aggregate_manifest_sha256": fingerprint,
            "identity_scope": "AGGREGATED_CATALOG_ONLY_NOT_RAW_DATA_CHECKSUM",
            "source_provenance": "CONNECTED_VETO_POSTGRES_READ_ONLY_AGGREGATES",
            "scientific_status": "OBSERVED_INVENTORY_NOT_VALIDATED_EXPERIMENT",
            "independent_experiments_proven": None,
            "verified_profit": None,
            "execution_permission": "NONE",
            "model_promotion": "BLOCKED",
            "overlapping_window_warning":
                "Thousands of backtest rows can share overlapping observations; count is not independent replicates.",
        },
    )
    event.validate()
    return event


async def snapshot_existing_veto_database(connection: Any) -> dict[str, Any]:
    # A bounded read-only transaction avoids split-watermark snapshots.
    async with connection.transaction(readonly=True, isolation="repeatable_read"):
        row = await asyncio.wait_for(connection.fetchrow(CATALOG_QUERY), timeout=20.0)
    if row is None:
        raise ValueError("No VETO research inventory returned")
    receipt = snapshot_receipt(dict(row))
    saved = await append_receipt(connection, receipt)
    chain = await verify_receipts(connection, receipt.stream_id)
    return {
        "source": "VETO_EXISTING_PRIVATE_DATABASE",
        "receipt": saved,
        "chain": chain,
        "counts": receipt.payload["counts"],
        "source_watermark": receipt.payload["watermark"],
        "public_release": False,
        "trading_authority": "NONE",
    }


async def _main():
    dsn = os.getenv("VETO_ALPHA_RESEARCH_DATABASE_URL")
    if not dsn:
        raise RuntimeError("VETO_ALPHA_RESEARCH_DATABASE_URL not configured; refusing inventory run")
    conn = await open_connection(dsn)
    try:
        outcome = await snapshot_existing_veto_database(conn)
        print(json.dumps(outcome, default=str, sort_keys=True))
    finally:
        await conn.close()


if __name__ == "__main__":
    asyncio.run(_main())
