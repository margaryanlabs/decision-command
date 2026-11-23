"""Dependency-free safety and data-integrity tests for VETO ZERO offline research."""
from __future__ import annotations

import json
import sqlite3
import tempfile
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path

from veto_intelligence.offline_evidence_ledger import (
    open_ledger, record_forecast, record_outcome, report, verify,
)

T0 = datetime(2026, 11, 1, 12, 0, tzinfo=timezone.utc)


class TestVetoZeroOfflineEvidence(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.file = Path(self.temp.name) / "zero.sqlite"
        self.db = open_ledger(self.file, create=True)
        self.addCleanup(self.db.close)

    def forecast(self, **changes):
        args = dict(forecast_id="BTC-0001", symbol="BTC", asof=T0.isoformat(),
                    target=(T0 + timedelta(hours=1)).isoformat(), probability=0.3,
                    baseline=0.1, model="risk-v1", source="local synthetic fixture",
                    event_definition="abs(log(next_close/current_close)) > 1.5*trailing24h_rms", now=T0)
        args.update(changes)
        return record_forecast(self.db, **args)

    def test_empty_ledger_is_not_an_alpha_claim(self):
        result = report(self.db)
        self.assertTrue(result["chain_valid"])
        self.assertEqual(result["settled"], 0)
        self.assertIsNone(result["model_brier"])
        self.assertFalse(result["scientifically_validated"])
        self.assertFalse(result["trade_execution_enabled"])

    def test_forecast_then_outcome_brier_and_baseline(self):
        self.forecast()
        record_outcome(self.db, forecast_id="BTC-0001", event=1,
                       observed_at=(T0 + timedelta(hours=1)).isoformat(),
                       source="synthetic test outcome", now=T0 + timedelta(hours=1, seconds=5))
        r = report(self.db)
        self.assertEqual(r["forecasts"], 1)
        self.assertEqual(r["settled"], 1)
        self.assertAlmostEqual(r["model_brier"], 0.49)
        self.assertAlmostEqual(r["baseline_brier"], 0.81)
        self.assertAlmostEqual(r["model_minus_baseline"], -0.32)
        self.assertEqual(r["records"], 2)

    def test_duplicate_forecasts_and_duplicate_outcomes_are_rejected(self):
        self.forecast()
        with self.assertRaises(sqlite3.IntegrityError):
            self.forecast()
        self.assertEqual(verify(self.db)["records"], 1)
        args = dict(forecast_id="BTC-0001", event=0,
                    observed_at=(T0 + timedelta(hours=1)).isoformat(),
                    source="test", now=T0 + timedelta(hours=1, minutes=1))
        record_outcome(self.db, **args)
        with self.assertRaises(sqlite3.IntegrityError):
            record_outcome(self.db, **args)
        self.assertEqual(report(self.db)["settled"], 1)

    def test_future_target_and_source_asof_are_required(self):
        for kwargs in (
            {"target": T0.isoformat()},
            {"target": (T0 - timedelta(seconds=1)).isoformat()},
            {"asof": (T0 + timedelta(seconds=5)).isoformat()},
            {"asof": T0.replace(tzinfo=None).isoformat()},
            {"probability": float("nan")},
            {"probability": 1.01},
            {"baseline": -0.1},
            {"symbol": "XAU"},
            {"source_sha256": "not-a-hash"},
            {"event_definition": ""},
        ):
            with self.subTest(kwargs=kwargs), self.assertRaises(ValueError):
                self.forecast(**kwargs)
        self.assertEqual(verify(self.db)["records"], 0)

    def test_outcome_requires_matured_target_and_valid_binary_event(self):
        self.forecast()
        with self.assertRaises(ValueError):
            record_outcome(self.db, forecast_id="BTC-0001", event=1,
                observed_at=(T0 + timedelta(minutes=59)).isoformat(),
                source="test", now=T0 + timedelta(hours=1))
        with self.assertRaises(ValueError):
            record_outcome(self.db, forecast_id="BTC-0001", event=True,
                observed_at=(T0 + timedelta(hours=1)).isoformat(),
                source="test", now=T0 + timedelta(hours=1))
        with self.assertRaises(ValueError):
            record_outcome(self.db, forecast_id="unknown", event=0,
                observed_at=(T0 + timedelta(hours=1)).isoformat(),
                source="test", now=T0 + timedelta(hours=1))

    def test_append_only_sqlite_triggers_prevent_accidental_edits(self):
        self.forecast()
        with self.assertRaises(sqlite3.DatabaseError):
            self.db.execute("UPDATE ledger_events SET payload='{}' WHERE seq=1")
        with self.assertRaises(sqlite3.DatabaseError):
            self.db.execute("DELETE FROM ledger_events WHERE seq=1")
        self.assertTrue(verify(self.db)["chain_valid"])

    def test_detects_modified_chain_even_if_update_trigger_was_removed(self):
        self.forecast()
        self.db.execute("DROP TRIGGER ledger_reject_update")
        self.db.execute("UPDATE ledger_events SET payload='{}' WHERE seq=1")
        with self.assertRaises(ValueError):
            verify(self.db)
        with self.assertRaises(ValueError):
            report(self.db)

    def test_non_monotonic_local_clock_is_rejected(self):
        self.forecast()
        with self.assertRaises(ValueError):
            self.forecast(forecast_id="BTC-0002", now=T0-timedelta(seconds=1),
                          asof=(T0-timedelta(seconds=2)).isoformat())
        self.assertEqual(verify(self.db)["records"], 1)

    def test_source_fingerprint_persisted_but_not_independent_attestation(self):
        self.forecast(source_sha256="1" * 64)
        data = json.loads(self.db.execute("SELECT payload FROM ledger_events WHERE seq=1").fetchone()[0])
        self.assertEqual(data["source_sha256"], "1" * 64)
        self.assertFalse(report(self.db)["source_data_attested"])


if __name__ == "__main__":
    unittest.main()
