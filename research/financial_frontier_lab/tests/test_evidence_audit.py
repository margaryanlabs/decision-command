"""End-to-end read-only scientific evidence verification, synthetic fixtures only."""
import csv
import json
from pathlib import Path
import sqlite3
import tempfile
import unittest

from research.financial_frontier_lab.engine import Bar, Registry
from research.financial_frontier_lab.autonomy import run_cycle
from research.financial_frontier_lab.evidence_audit import audit_evidence
from test_lab import bars


class EvidenceAuditTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.home = self.root / "research"
        r = Registry(self.home / "registry.sqlite3")
        r.seed()
        r.con.close()

    def test_empty_seed_is_explicitly_empty_not_discovery(self):
        a = audit_evidence(self.home)
        self.assertEqual(a["sqliteHypotheses"], 2)
        self.assertEqual(a["sqliteExperiments"], 0)
        self.assertEqual(a["verifiedLocalMissions"], 0)
        self.assertEqual(a["scientificDiscoveries"], 0)
        self.assertFalse(a["marketSourceAuthenticityVerified"])

    def test_real_offline_cycle_record_is_counted_and_tamper_blocked(self):
        sample = self.root / "sample.csv"
        with sample.open("w", newline="") as file:
            writer = csv.writer(file)
            writer.writerow(Bar.__dataclass_fields__)
            for row in bars(460):
                writer.writerow([getattr(row, key) for key in Bar.__dataclass_fields__])
        run_cycle(sample, source="SYNTHETIC_ONLY_NO_TRADING", home=self.home)
        a = audit_evidence(self.home)
        self.assertEqual(a["sqliteExperiments"], 1)
        self.assertEqual(a["sqliteScientificCycles"], 1)
        self.assertEqual(a["verifiedLocalMissions"], 0)
        self.assertEqual(a["archivedCompletedWorkers"], 0)
        self.assertFalse(a["confirmedMarketEdge"])
        db = sqlite3.connect(self.home / "registry.sqlite3")
        with db:
            db.execute("UPDATE scientific_cycles SET payload_sha256 = ?", ("0"*64,))
        db.close()
        with self.assertRaisesRegex(ValueError, "broken evidence chain"):
            audit_evidence(self.home)

    def test_source_receipt_never_accepted_without_matching_payload(self):
        csvfile = self.home / "binance_futures_BTCUSDT_15m.csv"
        csvfile.write_text("forged payload")
        with self.assertRaisesRegex(ValueError, "present together"):
            audit_evidence(self.home)


if __name__ == "__main__":
    unittest.main()
