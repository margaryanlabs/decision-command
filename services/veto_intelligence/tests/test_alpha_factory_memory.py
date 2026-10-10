"""Alpha Factory private research memory safety contracts."""
from __future__ import annotations

import asyncio
from datetime import datetime, timezone

import pytest

from veto_intelligence.alpha_factory_memory import (
    ResearchReceipt, append_receipt, report_receipt, verify_receipts,
)


def fixture():
    return {
        "protocolVersion": "alpha-factory-observed-snapshot-v1",
        "dataSource": "KRAKEN_PUBLIC_SPOT_XBTUSD_1H",
        "researchState": "EXPLORATORY_NOT_VALIDATED",
        "permission": "RESEARCH_ONLY",
        "capitalPermission": "NONE",
        "executionPermission": "NONE",
        "proposedModelPromotion": "BLOCKED",
        "paperTradingStatus": "NOT_RUNNING",
        "dataProvenance": {
            "datasetSha256": "f" * 64,
            "lastCandleExcluded": True,
            "candles": 719,
            "lastClosedAt": "2026-10-10T11:00:00Z",
            "observedAt": "2026-10-10T11:15:00Z",
        },
        "experiment": {
            "source": "USER_CSV",
            "datasetRows": 719,
            "developmentBars": 431,
            "validationBars": 144,
            "sealedHoldoutBars": 144,
            "allInTurnoverCostBps": 9,
            "strategies": [
                {"spec": {"id": f"TREND-{i}"}, "validationReturnPct": i / 100,
                 "maxDrawdownPct": i / 10, "state": "RESEARCH_ONLY"}
                for i in range(9)
            ],
        },
    }


def test_report_receipt_compacts_bounded_evidence_without_claiming_profit():
    receipt = report_receipt(fixture())
    assert receipt.kind == "EXPERIMENT_REPORTED"
    assert receipt.dataset_sha256 == "f" * 64
    assert receipt.payload["promotable"] is False
    assert receipt.payload["executable"] is False
    assert receipt.payload["scientific_state"] == "EXPLORATORY_NOT_REPLICATED"
    assert len(receipt.payload["models"]) == 9
    assert len(receipt.idempotency_key) < 160
    assert receipt == report_receipt(fixture())


@pytest.mark.parametrize("key, value", [
    ("researchState", "CONFIRMED_ALPHA"),
    ("capitalPermission", "LIVE"),
    ("executionPermission", "EXECUTE"),
    ("permission", "TRADE"),
    ("paperTradingStatus", "RUNNING"),
    ("proposedModelPromotion", "APPROVED"),
    ("dataSource", "SYNTHETIC"),
])
def test_cannot_make_authoritative_or_synthetic_report_into_database_receipt(key, value):
    report = fixture()
    report[key] = value
    with pytest.raises(ValueError):
        report_receipt(report)


def test_missing_holdout_wrong_dataset_and_nonfinite_content_fail_closed():
    report = fixture()
    report["experiment"]["sealedHoldoutBars"] = 0
    with pytest.raises(ValueError, match="holdout"):
        report_receipt(report)
    report = fixture()
    report["experiment"]["datasetRows"] = 900
    with pytest.raises(ValueError, match="mismatch"):
        report_receipt(report)
    report = fixture()
    report["experiment"]["strategies"][0]["validationReturnPct"] = float("nan")
    with pytest.raises(ValueError):
        report_receipt(report)


def test_research_receipt_rejects_nonjson_and_unbounded_payloads():
    with pytest.raises(ValueError, match="Unknown"):
        ResearchReceipt("alpha-factory.btcusd.1h", "AF-0123456789012", "LIVE_ORDER",
                        "AF-ABC", None, {"anything": True}).validate()
    with pytest.raises(ValueError, match="64"):
        ResearchReceipt("alpha-factory.btcusd.1h", "AF-0123456789012", "EXPERIMENT_REPORTED",
                        "AF-ABC", None, {"text": "X" * 66000}).validate()


class InMemoryDB:
    def __init__(self):
        self.rows = []
        self.queries = []

    async def fetchrow(self, sql, *params):
        self.queries.append(sql)
        if "insert into" in sql.lower():
            stream_id, key, kind, hypothesis_id, dataset_hash, payload = params
            for row in self.rows:
                if row["stream_id"] == stream_id and row["idempotency_key"] == key:
                    return None
            import json
            row = {
                "event_id": len(self.rows) + 1,
                "stream_id": stream_id,
                "idempotency_key": key,
                "sequence_number": len(self.rows) + 1,
                "event_kind": kind,
                "hypothesis_id": hypothesis_id,
                "dataset_sha256": dataset_hash,
                "payload": json.loads(payload),
                "row_sha256": "a" * 64,
                "observed_at": datetime.now(timezone.utc),
                "prev_sha256": "0" * 64,
                "independently_computed_sha256": "a" * 64,
            }
            self.rows.append(row)
            return row
        return next((r for r in self.rows if r["stream_id"] == params[0] and r["idempotency_key"] == params[1]), None)

    async def fetch(self, sql, *params):
        self.queries.append(sql)
        return [r for r in self.rows if r["stream_id"] == params[0]]


def test_idempotent_receipt_write_replays_without_overwriting():
    db = InMemoryDB()
    receipt = report_receipt(fixture())
    first = asyncio.run(append_receipt(db, receipt))
    second = asyncio.run(append_receipt(db, receipt))
    assert first["inserted"] is True
    assert second["inserted"] is False
    assert len(db.rows) == 1
    assert any("on conflict(stream_id,idempotency_key) do nothing" in q.lower() for q in db.queries)
    with pytest.raises(ValueError, match="collision"):
        asyncio.run(append_receipt(db, ResearchReceipt(
            receipt.stream_id, receipt.idempotency_key, receipt.kind,
            receipt.hypothesis_id, receipt.dataset_sha256, {"changed": True}
        )))


def test_chain_verification_checks_row_hash_and_sequence_continuity():
    db = InMemoryDB()
    asyncio.run(append_receipt(db, report_receipt(fixture())))
    verified = asyncio.run(verify_receipts(db, "alpha-factory.btcusd.1h"))
    assert verified["chain"] == "VERIFIED"
    assert verified["records"] == 1
    db.rows[0]["row_sha256"] = "b" * 64
    with pytest.raises(ValueError, match="verification"):
        asyncio.run(verify_receipts(db, "alpha-factory.btcusd.1h"))


def test_development_only_evolution_grid_is_bounded_in_private_memory():
    report = fixture()
    report["evolution"] = {
        "protocol": "alpha-factory-grid-development-selection-v0.4",
        "authority": "RESEARCH_ONLY",
        "candidateCount": 156,
        "screenedOnlyOn": "DEVELOPMENT",
        "validationUse": "DESCRIPTIVE_REPORT_AFTER_SELECTION",
        "holdoutUse": "UNOPENED",
        "assessment": "EXPLORATORY_GRID_SEARCH_NOT_CONFIRMED_ALPHA",
        "dataRows": 719,
        "selectedCount": 1,
        "split": {"developmentEndExclusive": 431,
                  "validationEndExclusive": 575, "sealedHoldoutBars": 144},
        "shortlisted": [{
            "spec": {"id": "GRID-TREND-8-36", "family": "TREND", "fast": 8, "slow": 36},
            "status": "EXPLORATORY_ONLY_NO_ADMISSION",
            "developmentReturnPct": 1.5, "validationReturnPct": -1.0,
            "validationDrawdownPct": 5.0, "developmentEntries": 4,
        }],
    }
    receipt = report_receipt(report)
    assert receipt.payload["evolution"]["prespecified_variants"] == 156
    assert receipt.payload["evolution"]["final_holdout_scored"] is False
    assert receipt.payload["evolution"]["no_model_promotion"] is True
    assert receipt.payload["evolution"]["shortlist"][0]["validation_return_pct"] == -1.0
    assert receipt.payload["promotable"] is False

    for key, malicious in [
        ("holdoutUse", "SCORED"),
        ("authority", "LIVE"),
        ("candidateCount", 157),
        ("selectedCount", 150),
        ("assessment", "CONFIRMED_ALPHA"),
    ]:
        changed = fixture()
        changed["evolution"] = {**report["evolution"], key: malicious}
        with pytest.raises(ValueError):
            report_receipt(changed)


def test_grid_rejects_mutated_validation_split_or_duplicate_selected_models():
    report = fixture()
    report["evolution"] = {
        "protocol": "alpha-factory-grid-development-selection-v0.4",
        "authority": "RESEARCH_ONLY", "candidateCount": 156,
        "screenedOnlyOn": "DEVELOPMENT",
        "validationUse": "DESCRIPTIVE_REPORT_AFTER_SELECTION",
        "holdoutUse": "UNOPENED",
        "assessment": "EXPLORATORY_GRID_SEARCH_NOT_CONFIRMED_ALPHA",
        "dataRows": 719,
        "selectedCount": 0, "shortlisted": [],
        "split": {"developmentEndExclusive": 431,
                  "validationEndExclusive": 576, "sealedHoldoutBars": 144},
    }
    with pytest.raises(ValueError, match="selection/holdout"):
        report_receipt(report)
