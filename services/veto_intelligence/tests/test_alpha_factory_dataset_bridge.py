"""Bounded VETO data catalog tests: source snapshots are never trading claims."""
from __future__ import annotations

from datetime import datetime, timezone
import json

import pytest

from veto_intelligence.alpha_factory_dataset_bridge import (
    CATALOG_HYPOTHESIS, CATALOG_STREAM, CATALOG_VERSION, COUNT_FIELDS,
    snapshot_receipt,
)


def source_row():
    return {
        "backtest_runs": 9086,
        "completed_backtests": 9086,
        "most_recent_backtest_at": datetime(2026, 10, 10, 11, 21, tzinfo=timezone.utc),
        "admission_v02_rows": 6009,
        "admission_v03_rows": 3077,
        "research_candidates": 18,
        "held_candidates": 17,
        "research_eligible_candidates": 1,
        "experiment_registry_rows": 0,
        "research_snapshots": 0,
        "modeled_paper_fills": 0,
        "shadow_enrollments": 0,
    }


def test_canonical_catalog_snapshot_never_claims_alpha_or_execution():
    original = snapshot_receipt(source_row())
    replay = snapshot_receipt(dict(reversed(list(source_row().items()))))
    assert original == replay
    assert original.stream_id == CATALOG_STREAM
    assert original.hypothesis_id == CATALOG_HYPOTHESIS
    assert original.kind == "DATASET_OBSERVED"
    assert original.dataset_sha256 is None
    assert original.payload["protocol"] == CATALOG_VERSION
    assert original.payload["identity_scope"] == "AGGREGATED_CATALOG_ONLY_NOT_RAW_DATA_CHECKSUM"
    assert original.payload["scientific_status"] == "OBSERVED_INVENTORY_NOT_VALIDATED_EXPERIMENT"
    assert original.payload["independent_experiments_proven"] is None
    assert original.payload["verified_profit"] is None
    assert original.payload["execution_permission"] == "NONE"
    assert original.payload["model_promotion"] == "BLOCKED"
    assert original.payload["counts"]["backtest_runs"] == 9086
    assert len(original.idempotency_key) <= 160
    assert "private" not in original.payload["source_provenance"].lower()
    assert "password" not in json.dumps(original.payload).lower()


@pytest.mark.parametrize("field,value", [
    ("backtest_runs", -1),
    ("backtest_runs", 12.5),
    ("backtest_runs", True),
    ("backtest_runs", "9086"),
    ("completed_backtests", 999999),
    ("admission_v03_rows", 9000),
    ("research_eligible_candidates", 900),
    ("research_candidates", 0),
])
def test_invalid_source_aggregate_rejected(field,value):
    row = source_row()
    row[field] = value
    with pytest.raises(ValueError):
        snapshot_receipt(row)


def test_missing_or_untrusted_watermark_rejected():
    row = source_row()
    row.pop("modelled_paper_fills", None)
    # Exact column spelling is enforced; missing any fixed query counter fails.
    row.pop("modeled_paper_fills", None)
    with pytest.raises(ValueError, match="Missing"):
        snapshot_receipt(row)

    row = source_row()
    row["most_recent_backtest_at"] = datetime(2026, 10, 10)
    with pytest.raises(ValueError, match="timezone"):
        snapshot_receipt(row)

    row = source_row()
    row["most_recent_backtest_at"] = "arbitrary time"
    with pytest.raises(ValueError, match="watermark"):
        snapshot_receipt(row)


def test_identity_changes_when_experiment_count_or_watermark_changes():
    first = snapshot_receipt(source_row())
    changed = source_row()
    changed["backtest_runs"] += 1
    changed["completed_backtests"] += 1
    next_receipt = snapshot_receipt(changed)
    assert first.idempotency_key != next_receipt.idempotency_key

    changed = source_row()
    changed["most_recent_backtest_at"] = datetime(2026, 10, 11, tzinfo=timezone.utc)
    assert snapshot_receipt(changed).idempotency_key != first.idempotency_key


def test_declared_count_fields_are_constant():
    assert len(COUNT_FIELDS) == 11
    assert "backtest_runs" in COUNT_FIELDS
    assert "research_candidates" in COUNT_FIELDS
