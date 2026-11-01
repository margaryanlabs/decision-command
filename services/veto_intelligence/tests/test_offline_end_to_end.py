"""VETO ZERO real SQLite integration: synthetic candles, no mocks or network."""
from __future__ import annotations

import json
import tempfile
import unittest
from datetime import timedelta
from pathlib import Path

from test_offline_risk_forecaster import START, fixture
from veto_intelligence.offline_evidence_ledger import open_ledger, report, verify
from veto_intelligence.offline_risk_forecaster import fit_model, record_prediction
from veto_intelligence.offline_risk_settlement import settle_from_snapshots


class TestOfflineEndToEnd(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.before = self.root / "before"
        self.after = self.root / "after"
        self.before.mkdir()
        self.after.mkdir()
        self.n = 340
        for symbol, offset in (("BTC", 0), ("ETH", 20), ("SOL", 60)):
            (self.before / (symbol + "USDT.json")).write_text(json.dumps(fixture(offset, n=self.n)))
            (self.after / (symbol + "USDT.json")).write_text(json.dumps(fixture(offset, n=self.n + 1)))
        self.cutoff = START + timedelta(hours=self.n)
        self.model = fit_model(self.before, cutoff=self.cutoff,
                               now=self.cutoff + timedelta(minutes=2))
        self.database = self.root / "evidence.sqlite"
        db = open_ledger(self.database, create=True)
        db.close()

    def test_real_receipt_then_independently_settled_hourly_outcome(self):
        prediction = record_prediction(
            self.database, model=self.model,
            candles_path=self.before / "BTCUSDT.json",
            forecast_id="BTC-synth-001", symbol="BTC",
            now=self.cutoff + timedelta(minutes=5))
        self.assertEqual(prediction["seq"], 1)
        self.assertEqual(prediction["prediction"]["asof"],
                         self.cutoff.isoformat(timespec="milliseconds").replace("+00:00", "Z"))
        db = open_ledger(self.database)
        try:
            mid = report(db)
            self.assertEqual(mid["forecasts"], 1)
            self.assertEqual(mid["unsettled"], 1)
            self.assertIsNone(mid["model_brier"])
        finally:
            db.close()
        settlement = settle_from_snapshots(
            self.database, forecast_id="BTC-synth-001",
            before_path=self.before / "BTCUSDT.json",
            after_path=self.after / "BTCUSDT.json",
            now=self.cutoff + timedelta(hours=1, minutes=5))
        self.assertEqual(settlement["seq"], 2)
        self.assertIn(settlement["binary_event"], (0, 1))
        db = open_ledger(self.database)
        try:
            finished = report(db)
            self.assertTrue(verify(db)["chain_valid"])
            self.assertEqual(finished["forecasts"], 1)
            self.assertEqual(finished["settled"], 1)
            self.assertEqual(finished["unsettled"], 0)
            self.assertIsNotNone(finished["model_brier"])
            self.assertFalse(finished["scientifically_validated"])
            self.assertFalse(finished["trade_execution_enabled"])
        finally:
            db.close()

    def test_no_premature_settlement_and_original_prediction_survives(self):
        record_prediction(
            self.database, model=self.model,
            candles_path=self.before / "ETHUSDT.json",
            forecast_id="ETH-synth-001", symbol="ETH",
            now=self.cutoff + timedelta(minutes=5))
        with self.assertRaisesRegex(ValueError, "TARGET_NOT_MATURE"):
            settle_from_snapshots(
                self.database, forecast_id="ETH-synth-001",
                before_path=self.before / "ETHUSDT.json",
                after_path=self.after / "ETHUSDT.json",
                now=self.cutoff + timedelta(minutes=50))
        db = open_ledger(self.database)
        try:
            status = report(db)
            self.assertEqual(status["records"], 1)
            self.assertEqual(status["settled"], 0)
        finally:
            db.close()


if __name__ == "__main__":
    unittest.main()
