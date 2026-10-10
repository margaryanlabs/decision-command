"""Reproducibility check uses the ORIGINAL saved OHLCV input, never fake proof."""
import csv
import json
from pathlib import Path
import sqlite3
import tempfile
import unittest

from research.financial_frontier_lab.autonomy import run_cycle
from research.financial_frontier_lab.engine import Bar, Registry, read_bars
from research.financial_frontier_lab.replay_audit import replay_experiments
from research.financial_frontier_lab.source_archive import freeze_source
from test_lab import bars


class ReplayAuditTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.home = Path(self.temp.name) / "research"
        r = Registry(self.home / "registry.sqlite3")
        r.seed()
        r.con.close()
        self.source = "BINANCE_USDM:BTCUSDT:CLOSED_15M_BARS"
        self.csv = self.home / "binance_futures_BTCUSDT_15m.csv"

    def cycle(self):
        with self.csv.open("w", newline="") as f:
            writer = csv.writer(f)
            writer.writerow(Bar.__dataclass_fields__)
            for b in bars(380):
                writer.writerow([getattr(b, k) for k in Bar.__dataclass_fields__])
        _, sha = read_bars(self.csv)
        cycle = run_cycle(self.csv, source=self.source, home=self.home)
        return cycle, sha

    def test_deterministic_replay_of_real_stored_experiment(self):
        cycle, sha = self.cycle()
        freeze_source(self.home, "BTCUSDT", sha)
        result = replay_experiments(self.home)
        self.assertEqual(result["selectedExperimentCount"], 1)
        self.assertEqual(result["exactLocalReplays"], 1)
        self.assertEqual(result["missingRawArchive"], 0)
        self.assertEqual(result["items"][0]["experimentId"], cycle["experiment_id"])
        self.assertEqual(result["items"][0]["dataSha256"], sha)
        self.assertEqual(result["status"], "LOCAL_REPLAY_COMPLETE_ONLY")
        self.assertFalse(result["independentReplication"])
        self.assertFalse(result["marketSourceAuthenticityVerified"])
        self.assertEqual(result["vetoProductionAdmission"], "BLOCKED")

    def test_previous_experiment_without_archived_source_reports_gap(self):
        self.cycle()
        result = replay_experiments(self.home)
        self.assertEqual(result["exactLocalReplays"], 0)
        self.assertEqual(result["missingRawArchive"], 1)
        self.assertEqual(result["status"], "PARTIAL_REPLAY_HISTORICAL_INPUT_MISSING")

    def test_mismatched_raw_bytes_fail_closed(self):
        _, sha = self.cycle()
        freeze_source(self.home, "BTCUSDT", sha)
        archived = self.home / "datasets" / (sha + ".csv")
        archived.write_bytes(archived.read_bytes() + b"\n")
        with self.assertRaisesRegex(ValueError, "Immutable market input data was modified"):
            replay_experiments(self.home)

    def test_no_synthetic_discovery_without_experiments(self):
        result = replay_experiments(self.home)
        self.assertEqual(result["status"], "NO_RECORDED_EXPERIMENTS")
        self.assertEqual(result["items"], [])
        self.assertEqual(result["verifiedDiscoveries"], 0)

    def test_replay_rejects_damaged_persisted_experiment_checksum(self):
        self.cycle()
        conn = sqlite3.connect(self.home / "registry.sqlite3")
        with conn:
            conn.execute("UPDATE experiments SET payload_sha256=?", ("0" * 64,))
        conn.close()
        with self.assertRaisesRegex(ValueError, "Tampered recorded research experiment"):
            replay_experiments(self.home)


if __name__ == "__main__":
    unittest.main()
