"""Four-fold walk-forward method checks; synthetic markets only, not proof of alpha."""
from __future__ import annotations

import json
import tempfile
import unittest
from datetime import timedelta
from pathlib import Path

from test_offline_risk_forecaster import START, fixture
from veto_intelligence.offline_walk_forward import (
    FOLD_COUNT, FOLD_TEST_HOURS, walk_forward,
)

N = 798


class TestOfflineWalkForward(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temp = tempfile.TemporaryDirectory()
        cls.root = Path(cls.temp.name)
        for symbol, offset in (("BTC", 0), ("ETH", 20), ("SOL", 60)):
            (cls.root / f"{symbol}USDT.json").write_text(json.dumps(fixture(offset, n=N)))
        cls.report = walk_forward(cls.root, now=START + timedelta(hours=N + 1))

    @classmethod
    def tearDownClass(cls):
        cls.temp.cleanup()

    def test_four_disjoint_chronological_folds(self):
        folds = self.report["folds"]
        self.assertEqual(len(folds), FOLD_COUNT)
        self.assertTrue(self.report["disjoint_test_windows"])
        self.assertEqual(self.report["pooled_test"]["four"]["n"], 3 * FOLD_TEST_HOURS * FOLD_COUNT)
        for fold in folds:
            self.assertEqual(fold["test_rows"], 3 * FOLD_TEST_HOURS)
            self.assertLess(fold["train_last_closed_utc"], fold["test_first_asof_utc"])
            self.assertFalse(fold["prospective_test"])
        for earlier, later in zip(folds, folds[1:]):
            self.assertLess(earlier["test_last_target_closed_utc"], later["test_first_asof_utc"])

    def test_forecast_asof_is_closed_candle_time_not_open(self):
        # First training ends at candle index 299; first test candle is 301.
        # Features of candle 301 only become knowable at its close, index 302.
        expected = START + timedelta(hours=302)
        self.assertEqual(
            self.report["folds"][0]["test_first_asof_utc"],
            expected.isoformat(),
        )
        self.assertEqual(
            self.report["folds"][0]["test_last_target_closed_utc"],
            (START + timedelta(hours=398)).isoformat(),
        )

    def test_no_pretend_profit_or_scientific_confirmation(self):
        self.assertEqual(self.report["prospective_events"], 0)
        for key in ("validated_alpha", "trading_enabled", "independent_replication", "source_attested"):
            self.assertFalse(self.report[key])
        self.assertEqual(self.report["four_better_than_range_folds"] +
                         self.report["four_worse_or_equal_folds"], FOLD_COUNT)
        self.assertIn("RETROSPECTIVE", self.report["conclusion"])

    def test_fold_level_scores_and_per_asset_visibility(self):
        for fold in self.report["folds"]:
            self.assertEqual(set(fold["per_symbol"]), {"BTC", "ETH", "SOL"})
            for key in ("constant", "range", "four"):
                self.assertTrue(0 <= fold["brier"][key] <= 1)
            self.assertEqual(len(fold["model_sha256"]), 64)
        for key in ("constant", "range", "four"):
            self.assertEqual(self.report["pooled_test"][key]["n"], 1152)

    def test_correlated_and_unaligned_sources_fail_closed(self):
        with tempfile.TemporaryDirectory() as root:
            p = Path(root)
            for symbol, offset in (("BTC", 0), ("ETH", 20), ("SOL", 60)):
                raw = fixture(offset, n=N)
                if symbol == "ETH":
                    for row in raw:
                        row[0] += 3_600_000
                        row[6] += 3_600_000
                (p / f"{symbol}USDT.json").write_text(json.dumps(raw))
            with self.assertRaisesRegex(ValueError, "TIMELINES_NOT_ALIGNED"):
                walk_forward(p, now=START + timedelta(hours=N + 2))

    def test_missing_history_and_future_candles_fail_closed(self):
        with self.assertRaisesRegex(ValueError, "FUTURE_SOURCE"):
            walk_forward(self.root, now=START + timedelta(hours=N - 1))
        with tempfile.TemporaryDirectory() as root:
            p = Path(root)
            for symbol, offset in (("BTC", 0), ("ETH", 20), ("SOL", 60)):
                (p / f"{symbol}USDT.json").write_text(json.dumps(fixture(offset, n=350)))
            with self.assertRaisesRegex(ValueError, "INSUFFICIENT"):
                walk_forward(p, now=START + timedelta(hours=N + 1))

    def test_mutating_only_last_holdout_does_not_change_first_three_fold_weights(self):
        with tempfile.TemporaryDirectory() as root:
            p = Path(root)
            for symbol, offset in (("BTC", 0), ("ETH", 20), ("SOL", 60)):
                rows = fixture(offset, n=N)
                for i in range(N - 15, N):
                    rows[i][4] = str(float(rows[i][4]) * 1.05)
                    rows[i][2] = str(max(float(rows[i][1]), float(rows[i][4])) + 1)
                    rows[i][3] = str(min(float(rows[i][1]), float(rows[i][4])) - 1)
                (p / f"{symbol}USDT.json").write_text(json.dumps(rows))
            second = walk_forward(p, now=START + timedelta(hours=N + 1))
            self.assertEqual([x["model_sha256"] for x in self.report["folds"]],
                             [x["model_sha256"] for x in second["folds"]])
            self.assertNotEqual(self.report["input_sha256"], second["input_sha256"])


if __name__ == "__main__":
    unittest.main()
