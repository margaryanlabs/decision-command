"""Publication-gate invariants; synthetic receipts only, NOT actual market evidence."""
from __future__ import annotations

import json
import tempfile
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path

from test_offline_reproduce import build_archive
from veto_intelligence.offline_research_gate import git_blob_sha, inspect


class TestOfflineResearchGovernance(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        build_archive(self.root, n=700)
        self.report = self.fixture_report()

    def fixture_report(self):
        first = datetime(2026, 9, 3, tzinfo=timezone.utc)
        folds = []
        for i, delta in enumerate([.004, -.0003, .00001, -.0038]):
            at = first + timedelta(hours=i*120)
            f, r = .11 + delta, .11
            folds.append({"fold": i + 1, "test_first_asof_utc": at.isoformat(),
                          "test_last_target_utc": (at+timedelta(hours=96)).isoformat(),
                          "test_rows": 288, "events": 36,
                          "brier": {"four": f, "range": r, "constant": .12},
                          "four_minus_range": delta,
                          "bySym": {s: {"four": f, "range": r, "events": 12} for s in ("BTC", "ETH", "SOL")}})
        pooled = {key: sum(f["brier"][key] for f in folds)/4 for key in ("constant", "range", "four")}
        return {"protocol": "veto-zero-frozen-archive-js-independent-method-crosscheck-20261101",
                "source_git_blobs": {s: git_blob_sha((self.root / (s + "USDT.json")).read_bytes())
                                     for s in ("BTC", "ETH", "SOL")},
                "source_signed_by_exchange": False, "source_read_from_github": True,
                "validated_alpha": False, "trade_execution_enabled": False,
                "bar_count_per_asset": 700, "folds": folds,
                "pooled": {"test_rows": 1152, "events": 144, "brier": pooled,
                           "four_better_folds": 2, "four_minus_range": pooled["four"] - pooled["range"]}}

    def test_accepts_consistent_diagnostic_but_denies_promotion(self):
        result = inspect(self.report, self.root)
        self.assertEqual(result["verdict"], "NO_STABLE_INCREMENTAL_EDGE")
        self.assertEqual(result["diagnostic_integrity"], "VERIFIED_AGAINST_LOCAL_ARCHIVE")
        self.assertEqual(result["trading_admission"], "DENIED")
        self.assertFalse(result["model_promotion_allowed"])
        self.assertEqual(result["four_better_than_range_folds"], 2)

    def test_self_consistent_diagnostic_without_archive_is_not_source_verified(self):
        result = inspect(self.report)
        self.assertEqual(result["diagnostic_integrity"], "SELF_CONSISTENT_ONLY")
        self.assertFalse(result["archived_source_checked"])
        self.assertFalse(result["validated_alpha"])

    def test_rejects_altered_source_or_git_id(self):
        name = self.root / "BTCUSDT.json"
        original = name.read_bytes()
        name.write_bytes(original + b" ")
        with self.assertRaisesRegex(ValueError, "FROZEN_SOURCE_HASH_MISMATCH"):
            inspect(self.report, self.root)
        name.write_bytes(original)
        self.report["source_git_blobs"]["BTC"] = "0" * 40
        with self.assertRaisesRegex(ValueError, "GIT_BLOB_MISMATCH"):
            inspect(self.report, self.root)

    def test_rejects_manipulated_fold_or_pooled_scores(self):
        self.report["folds"][0]["four_minus_range"] = -1.0
        with self.assertRaisesRegex(ValueError, "INCONSISTENT_FOLD_BRIER_DELTA"):
            inspect(self.report)
        self.report = self.fixture_report()
        self.report["pooled"]["brier"]["four"] = .001
        with self.assertRaisesRegex(ValueError, "INCONSISTENT_POOLED_BRIER"):
            inspect(self.report)

    def test_rejects_time_overlap_and_wrong_timestamps(self):
        self.report["folds"][1]["test_first_asof_utc"] = self.report["folds"][0]["test_first_asof_utc"]
        self.report["folds"][1]["test_last_target_utc"] = self.report["folds"][0]["test_last_target_utc"]
        with self.assertRaisesRegex(ValueError, "FOLD_CLOCK_OVERLAP"):
            inspect(self.report)
        self.report = self.fixture_report()
        self.report["folds"][1]["test_first_asof_utc"] = "2026-09-20T00:00:00"
        with self.assertRaisesRegex(ValueError, "REPORT_TIMESTAMP_NOT_UTC"):
            inspect(self.report)

    def test_rejects_fake_alpha_or_live_authority(self):
        self.report["validated_alpha"] = True
        with self.assertRaisesRegex(ValueError, "UNSUPPORTED_ALPHA"):
            inspect(self.report)
        self.report["validated_alpha"] = False
        self.report["source_signed_by_exchange"] = True
        with self.assertRaisesRegex(ValueError, "FALSE_SOURCE_PROVENANCE"):
            inspect(self.report)

    def test_rejects_unequal_asset_count_or_mismatched_events(self):
        del self.report["folds"][0]["bySym"]["SOL"]
        with self.assertRaisesRegex(ValueError, "FOLD_ASSET_COVERAGE"):
            inspect(self.report)
        self.report = self.fixture_report()
        self.report["pooled"]["events"] = 0
        with self.assertRaisesRegex(ValueError, "POOLED_EVENT_MISMATCH"):
            inspect(self.report)

    def test_rejects_report_dates_outside_original_frozen_archive(self):
        # Preserve internally consistent four folds while shifting all periods
        # beyond the end of the original frozen source candle window.
        shift = timedelta(days=60)
        for fold in self.report["folds"]:
            for key in ("test_first_asof_utc", "test_last_target_utc"):
                fold[key] = (datetime.fromisoformat(fold[key]) + shift).isoformat()
        with self.assertRaisesRegex(ValueError, "DIAGNOSTIC_FOLD_OUTSIDE_FROZEN_ARCHIVE"):
            inspect(self.report, self.root)

    def test_even_four_out_of_four_wins_cannot_unlock_trading(self):
        self.report = self.fixture_report()
        for fold in self.report["folds"]:
            fold["brier"]["four"] = .105
            fold["four_minus_range"] = -.005
            for asset in fold["bySym"].values():
                asset["four"] = .105
        self.report["pooled"]["brier"]["four"] = .105
        self.report["pooled"]["four_minus_range"] = -.005
        self.report["pooled"]["four_better_folds"] = 4
        result = inspect(self.report)
        self.assertEqual(result["verdict"], "REQUIRES_INDEPENDENT_FORWARD_REPLICATION")
        self.assertFalse(result["model_promotion_allowed"])
        self.assertEqual(result["trading_admission"], "DENIED")


if __name__ == "__main__":
    unittest.main()
