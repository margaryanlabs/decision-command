"""REAL 2026-10-10 public Binance connector snapshots, not synthetic prices.

We audit the actual privately Git-committed CSV bytes and preregistration
protocol before the future window. This test does NOT evaluate future labels.
"""
from pathlib import Path
import json
import tempfile
import unittest

from research.financial_frontier_lab.engine import read_bars
from research.financial_frontier_lab.prospective import _sealed
from research.financial_frontier_lab.staged_preregistration import (
    SEED_ROOT, audit_staged_preregistrations, import_staged_preregistrations,
)


class RealPreregistrationTests(unittest.TestCase):
    def test_actual_source_csv_and_three_future_plans_audit(self):
        report = audit_staged_preregistrations()
        self.assertEqual(report["status"], "THREE_GITHUB_STAGED_REAL_MARKET_PLANS_VERIFIED_LOCALLY")
        self.assertEqual(report["scientificDiscoveries"], 0)
        self.assertFalse(report["independentReplication"])
        self.assertEqual([p["symbol"] for p in report["plans"]],
                         ["BTCUSDT", "ETHUSDT", "SOLUSDT"])
        for row in report["plans"]:
            origin = SEED_ROOT / row["symbol"]
            self.assertGreaterEqual(row["trainingBars"], 900)
            self.assertEqual(row["productionAdmission"], "BLOCKED")
            self.assertFalse(row["externalTimestampAttested"])
            data = origin / (row["trainingDataSha256"] + ".csv")
            bars, sha = read_bars(data)
            self.assertEqual(sha, row["trainingDataSha256"])
            self.assertEqual(len(bars), row["trainingBars"])
            self.assertGreater(row["firstEligibleResultUtc"], row["holdoutStartUtc"])
            plan = _sealed(origin / (row["planSha256"] + ".json"))
            self.assertEqual(plan["holdoutObservationBars"], 96)

    def test_can_import_without_modifying_authoritative_git_frozen_evidence(self):
        with tempfile.TemporaryDirectory() as tmp:
            home = Path(tmp) / "research"
            first = import_staged_preregistrations(home)
            self.assertEqual(first["plans"], 3)
            self.assertEqual(first["newPrivateFiles"], 6)
            self.assertEqual(first["futureResultsCreated"], 0)
            self.assertFalse((home / "prospective-results").exists())
            second = import_staged_preregistrations(home)
            self.assertEqual(second["newPrivateFiles"], 0)
            data = json.loads(next((home / "preregistrations").glob("*.json")).read_text())
            self.assertEqual(data["scientificAuthority"], "RESEARCH_ONLY")
            self.assertFalse(data["independentReplication"])

    def test_fail_closed_when_original_market_sample_changes(self):
        with tempfile.TemporaryDirectory() as tmp:
            import shutil
            local = Path(tmp) / "frozen"
            shutil.copytree(SEED_ROOT, local)
            source = next((local / "BTCUSDT").glob("*.csv"))
            source.write_bytes(source.read_bytes() + b"\n")
            with self.assertRaisesRegex(ValueError, "SHA256|sample"):
                audit_staged_preregistrations(local)


if __name__ == "__main__":
    unittest.main()
