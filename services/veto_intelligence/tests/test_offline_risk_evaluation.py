"""Retrospective evaluation integrity checks; synthetic fixtures, no provider access."""
from __future__ import annotations

import json
import tempfile
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path

from test_offline_risk_forecaster import START, fixture
from veto_intelligence.offline_risk_evaluation import (
    _auc, _metrics, _paired_block_ci, evaluate,
)

N = 620


class TestOfflineRiskEvaluation(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temp = tempfile.TemporaryDirectory()
        cls.root = Path(cls.temp.name)
        for symbol, offset in (("BTC", 0), ("ETH", 20), ("SOL", 60)):
            (cls.root / f"{symbol}USDT.json").write_text(
                json.dumps(fixture(offset, n=N)), encoding="utf8"
            )
        cls.report = evaluate(cls.root, draws=100)

    @classmethod
    def tearDownClass(cls):
        cls.temp.cleanup()

    def test_strict_chronological_split_and_full_holdout(self):
        result = self.report
        self.assertTrue(result["split"]["training_fit_uses_only_prefix"])
        self.assertEqual(result["split"]["train_rows"], 3 * (int(N * .6) - 25))
        self.assertEqual(result["split"]["test_rows"], 3 * (N - 1 - int(N * .8)))
        self.assertEqual(result["future_prospective_samples"], 0)
        self.assertFalse(result["validated_alpha"])
        self.assertFalse(result["trading_enabled"])
        self.assertFalse(result["independently_replicated"])
        self.assertLess(result["split"]["train_last_closed_utc"],
                        result["split"]["validation_first_asof_utc"])
        self.assertLess(result["split"]["validation_first_asof_utc"],
                        result["split"]["test_first_asof_utc"])

    def test_validation_and_test_asof_are_closed_bar_times(self):
        # Raw timestamps are opens; a model only sees bar features after close.
        result = self.report["split"]
        train_end = int(N * .6) - 1
        valid_end = int(N * .8) - 1
        self.assertEqual(
            datetime.fromisoformat(result["validation_first_asof_utc"]),
            START + timedelta(hours=train_end + 2),
        )
        self.assertEqual(
            datetime.fromisoformat(result["test_first_asof_utc"]),
            START + timedelta(hours=valid_end + 2),
        )

    def test_full_four_feature_and_strong_range_only_baseline(self):
        result = self.report
        for key in ("four", "range", "constant"):
            item = result["metrics"][key]
            self.assertEqual(item["n"], result["split"]["test_rows"])
            self.assertTrue(0 <= item["brier"] <= 1)
            self.assertEqual(sum(b["count"] for b in item["calibration_bins"]), item["n"])
            self.assertIsNotNone(item["roc_auc"])
        self.assertEqual(result["paired_uncertainty"]["block_hours"], 24)
        self.assertFalse(result["paired_uncertainty"]["confirmatory"])
        self.assertEqual(result["risk_selectivity"]["marked"] + result["risk_selectivity"]["unmarked"],
                         result["split"]["test_rows"])

    def test_future_holdout_changes_do_not_refit_training(self):
        with tempfile.TemporaryDirectory() as folder:
            for symbol, offset in (("BTC", 0), ("ETH", 20), ("SOL", 60)):
                raw = fixture(offset, n=N)
                for i in range(N - 3, N):
                    raw[i][4] = str(float(raw[i][4]) * 1.1)
                    raw[i][2] = str(max(float(raw[i][1]), float(raw[i][4])) + 1)
                    raw[i][3] = str(min(float(raw[i][1]), float(raw[i][4])) - 1)
                (Path(folder) / f"{symbol}USDT.json").write_text(json.dumps(raw))
            second = evaluate(folder, draws=100)
            self.assertEqual(self.report["training_model_sha256"], second["training_model_sha256"])
            self.assertNotEqual(self.report["inputs_sha256"], second["inputs_sha256"])

    def test_unaligned_three_assets_rejected(self):
        with tempfile.TemporaryDirectory() as folder:
            for symbol, offset in (("BTC", 0), ("ETH", 20), ("SOL", 60)):
                bars = fixture(offset, n=N)
                if symbol == "SOL":
                    for bar in bars:
                        bar[0] += 3600000
                        bar[6] += 3600000
                (Path(folder) / f"{symbol}USDT.json").write_text(json.dumps(bars))
            with self.assertRaisesRegex(ValueError, "NOT_ALIGNED"):
                evaluate(folder, draws=100)

    def test_future_archive_rejected(self):
        with self.assertRaisesRegex(ValueError, "FUTURE_SOURCE"):
            evaluate(self.root, now=START + timedelta(hours=N-1), draws=100)

    def test_bootstrap_bounds_and_small_archive(self):
        with self.assertRaisesRegex(ValueError, "BOOTSTRAP_DRAWS_OUT_OF_BOUNDS"):
            evaluate(self.root, draws=1)
        with tempfile.TemporaryDirectory() as folder:
            for symbol, offset in (("BTC", 0), ("ETH", 20), ("SOL", 60)):
                (Path(folder) / f"{symbol}USDT.json").write_text(json.dumps(fixture(offset, n=300)))
            with self.assertRaisesRegex(ValueError, "INSUFFICIENT"):
                evaluate(folder, draws=100)

    def test_auc_ties_and_empty_class(self):
        rows = [dict(event=1, four=.5), dict(event=0, four=.5)]
        self.assertAlmostEqual(_auc(rows, "four"), .5)
        self.assertIsNone(_auc([dict(event=1, four=.5)], "four"))
        self.assertEqual(_metrics(rows, "four")["n"], 2)

    def test_paired_bootstrap_requires_all_assets_per_time(self):
        bad = [dict(at=1, symbol="BTC", event=1, four=.5, range=.5)]
        with self.assertRaisesRegex(ValueError, "UNBALANCED"):
            _paired_block_ci(bad, draws=100)


if __name__ == "__main__":
    unittest.main()
