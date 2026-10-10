"""Project Zero v0.4 synthetic tests. No evidence of market alpha."""
import csv
import json
from datetime import datetime, timezone, timedelta
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from research.financial_frontier_lab.missions import MissionBudget, execute_mission, prepare_manifest
from test_lab import bars


class MissionTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.home = self.root / "research_output"

    def manifest(self, symbols=("BTCUSDT", "ETHUSDT")):
        items = []
        for symbol in symbols:
            path = self.root / (symbol + ".csv")
            with path.open("w", newline="") as fp:
                out = csv.writer(fp)
                out.writerow(["open_ms", "open", "high", "low", "close", "volume", "taker_buy_base"])
                for r in bars(460):
                    out.writerow([r.open_ms, r.open, r.high, r.low, r.close, r.volume, r.taker_buy_base])
            items.append({
                "venue": "BINANCE_USDM",
                "symbol": symbol,
                "csv": path.name,
                "acquired_at_utc": "1970-01-06T00:00:00Z",
            })
        manifest_path = self.root / "mission.json"
        manifest_path.write_text(json.dumps({"datasets": items}))
        return manifest_path

    def test_runs_two_experiments_without_claiming_replication(self):
        path = self.manifest()
        result = execute_mission(path, home=self.home)
        self.assertFalse(result["idempotent_replay"])
        self.assertEqual(len(result["runs"]), 2)
        self.assertEqual(result["cross_asset_diagnostics"]["scientific_classification"],
                         "MULTI_ASSET_EXPLORATORY_ONLY")
        self.assertFalse(result["trading_authority"])
        self.assertEqual(result["production_gate"], "BLOCKED")
        self.assertEqual(result["cross_asset_diagnostics"]["scientific_discoveries"], [])
        self.assertEqual(len(list((self.home / "missions").glob("*.json"))), 1)
        self.assertEqual(len(list((self.home / "cycles").glob("*.json"))), 2)

    def test_identical_mission_does_not_run_again(self):
        path = self.manifest()
        first = execute_mission(path, home=self.home)
        with patch("research.financial_frontier_lab.missions.run_cycle",
                   side_effect=AssertionError("MUST_NOT_REEXECUTE")):
            second = execute_mission(path, home=self.home)
        self.assertTrue(second["idempotent_replay"])
        self.assertEqual(first["mission_id"], second["mission_id"])

    def test_rejects_duplicate_symbol_and_unsafe_paths(self):
        path = self.manifest(("BTCUSDT", "BTCUSDT"))
        with self.assertRaisesRegex(ValueError, "duplicate"):
            execute_mission(path, home=self.home)
        self.assertFalse(self.home.exists())
        path = self.manifest(("BTCUSDT",))
        obj = json.loads(path.read_text())
        obj["datasets"][0]["csv"] = "../secret.csv"
        path.write_text(json.dumps(obj))
        with self.assertRaisesRegex(ValueError, "escapes"):
            execute_mission(path, home=self.home)
        self.assertFalse(self.home.exists())

    def test_prepare_manifest_requires_matching_hashed_fetch_receipts(self):
        path = self.manifest(("ETHUSDT",))
        with self.assertRaisesRegex(ValueError, "receipt"):
            prepare_manifest(self.root, symbols=("ETHUSDT",))
        import hashlib
        dataset = self.root / "ETHUSDT.csv"
        target = self.root / "binance_futures_ETHUSDT_15m.csv"
        dataset.replace(target)
        receipt = {
            "venue": "BINANCE_USDM", "symbol": "ETHUSDT", "csv": target.name,
            "acquired_at_utc": "1970-01-06T00:00:00Z",
            "csv_sha256": hashlib.sha256(target.read_bytes()).hexdigest(),
        }
        (self.root / "binance_futures_ETHUSDT_15m.receipt.json").write_text(json.dumps(receipt))
        manifest = prepare_manifest(self.root, symbols=("ETHUSDT",))
        self.assertEqual(manifest["status"], "MANIFEST_PREPARED_NOT_EXECUTED")
        self.assertEqual(len(json.loads(Path(manifest["manifest"]).read_text())["datasets"]), 1)
        with target.open("a", encoding="utf-8") as stream:
            stream.write("\\n")
        with self.assertRaisesRegex(ValueError, "differs"):
            prepare_manifest(self.root, symbols=("ETHUSDT",))

    def test_rejects_incomplete_bar_and_excessive_budget(self):
        path = self.manifest(("SOLUSDT",))
        obj = json.loads(path.read_text())
        obj["datasets"][0]["acquired_at_utc"] = "1970-01-05T00:00:00Z"
        path.write_text(json.dumps(obj))
        with self.assertRaisesRegex(ValueError, "not closed"):
            execute_mission(path, home=self.home)
        with self.assertRaisesRegex(ValueError, "budget"):
            execute_mission(path, home=self.home, budget=MissionBudget(maximum_datasets=4))
        with self.assertRaisesRegex(ValueError, "network"):
            execute_mission(path, home=self.home, budget=MissionBudget(external_calls=1))


if __name__ == "__main__":
    unittest.main()
