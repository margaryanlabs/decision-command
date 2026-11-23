"""Snapshot-derived settlement tests, synthetic candles and mocked ledger only."""
from __future__ import annotations
import hashlib
import json
import sys
import tempfile
import types
import unittest
from datetime import timedelta
from pathlib import Path
from unittest.mock import patch

from veto_intelligence.offline_risk_settlement import settle_from_snapshots
from veto_intelligence.offline_risk_forecaster import EVENT_RULE
from test_offline_risk_forecaster import START, N, fixture

class FakeDB:
    def __init__(self, payload):
        self.payload = payload
    def execute(self, statement, params):
        return self
    def fetchone(self):
        return (json.dumps(self.payload),)
    def close(self):
        pass

class TestSettlement(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        root = Path(self.tmp.name)
        self.before = root / "before.json"
        self.after = root / "after.json"
        self.before.write_text(json.dumps(fixture()), encoding="utf8")
        self.after.write_text(json.dumps(fixture(n=N+1)), encoding="utf8")
        asof = START + timedelta(hours=N)
        target = asof + timedelta(hours=1)
        self.payload = {"id": "btc-1", "target_type": "PREDECLARED_BINARY_RISK_EVENT",
                        "model": "VETO_ZERO_E2A_STYLE_V1", "event_definition": EVENT_RULE,
                        "asof_utc": asof.isoformat(), "target_utc": target.isoformat(),
                        "source_sha256": hashlib.sha256(self.before.read_bytes()).hexdigest()}
        self.wall = target + timedelta(minutes=10)
        self.saved = {}
        ledger = types.ModuleType("veto_intelligence.offline_evidence_ledger")
        ledger.open_ledger = lambda path: FakeDB(self.payload)
        ledger.verify = lambda db: {"valid": True}
        def store(db, **fields):
            self.saved.update(fields)
            return {"seq": 2}
        ledger.record_outcome = store
        self.module_patch = patch.dict(sys.modules, {"veto_intelligence.offline_evidence_ledger": ledger})
        self.module_patch.start()
        self.addCleanup(self.module_patch.stop)

    def settle(self):
        return settle_from_snapshots("research.sqlite", forecast_id="btc-1", before_path=self.before,
                                     after_path=self.after, now=self.wall)

    def test_derive_outcome_from_exact_original_and_new_candle(self):
        result = self.settle()
        self.assertEqual(result["binary_event"], self.saved["event"])
        self.assertIn(self.saved["event"], (0,1))
        self.assertFalse(result["source_attested"])
        self.assertFalse(result["trade_execution_authorized"])

    def test_reject_fingerprint_mismatch(self):
        self.payload["source_sha256"] = "0"*64
        with self.assertRaisesRegex(ValueError, "FINGERPRINT"):
            self.settle()

    def test_reject_mutated_historical_close(self):
        after = fixture(n=N+1)
        after[N-1][4] = str(float(after[N-1][4]) + 10)
        after[N-1][2] = str(float(after[N-1][4]) + 11)
        self.after.write_text(json.dumps(after), encoding="utf8")
        with self.assertRaisesRegex(ValueError, "RECONCILED"):
            self.settle()

    def test_reject_changed_prior_candle_not_just_last(self):
        future = fixture(n=N+1)
        # The old implementation reconciled only before[-1]. A change to a
        # previous candle was silently ignored although source history differed.
        future[N-10][4] = str(float(future[N-10][4]) + 2)
        future[N-10][2] = str(float(future[N-10][4]) + 3)
        self.after.write_text(json.dumps(future), encoding="utf8")
        with self.assertRaisesRegex(ValueError, "CANDLE_SEQUENCE_NOT_RECONCILED"):
            self.settle()

    def test_accept_fully_consistent_rolling_snapshot(self):
        future = fixture(n=N+1)[10:]
        self.after.write_text(json.dumps(future), encoding="utf8")
        self.assertIn(self.settle()["binary_event"], (0, 1))

    def test_accept_minimal_25_bar_overlap(self):
        # Exactly 25 archived pre-event bars plus the newly closed outcome bar.
        future = fixture(n=N+1)[N-25:]
        self.after.write_text(json.dumps(future), encoding="utf8")
        # This still provides the required 25-bar overlap; it must pass.
        self.assertIn(self.settle()["binary_event"], (0, 1))

    def test_reject_unmatured_target(self):
        self.wall = START + timedelta(hours=N, minutes=59)
        with self.assertRaisesRegex(ValueError, "MATURE"):
            self.settle()

    def test_reject_different_event_definition(self):
        self.payload["event_definition"] = "some post-hoc target"
        with self.assertRaisesRegex(ValueError, "FROZEN"):
            self.settle()

    def test_reject_same_source_snapshot_path(self):
        with self.assertRaisesRegex(ValueError, "SEPARATE"):
            settle_from_snapshots("research.sqlite", forecast_id="btc-1",
                                  before_path=self.before, after_path=self.before, now=self.wall)

if __name__ == "__main__":
    unittest.main()
