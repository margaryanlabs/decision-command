"""Raw source preservation: synthetic 15m candles and integrity attack tests."""
import csv
import hashlib
from pathlib import Path
import tempfile
import unittest

from research.financial_frontier_lab.engine import Bar
from research.financial_frontier_lab.source_archive import freeze_source
from test_lab import bars


class RawArchiveTests(unittest.TestCase):
    def setUp(self):
        self.t = tempfile.TemporaryDirectory()
        self.addCleanup(self.t.cleanup)
        self.home = Path(self.t.name)
        self.csv = self.home / "binance_futures_BTCUSDT_15m.csv"
        with self.csv.open("w", newline="") as handle:
            writer = csv.writer(handle)
            writer.writerow(Bar.__dataclass_fields__)
            for bar in bars(320):
                writer.writerow([getattr(bar, k) for k in Bar.__dataclass_fields__])
        self.sha = hashlib.sha256(self.csv.read_bytes()).hexdigest()

    def test_immutable_source_can_be_reused_even_when_working_csv_overwritten(self):
        first = freeze_source(self.home, "BTCUSDT", self.sha)
        second = freeze_source(self.home, "BTCUSDT", self.sha)
        self.assertTrue(first["newArchive"])
        self.assertFalse(second["newArchive"])
        archived = self.home / "datasets" / (self.sha + ".csv")
        self.csv.unlink()
        self.assertEqual(hashlib.sha256(archived.read_bytes()).hexdigest(), self.sha)
        self.assertEqual(len(list((self.home / "datasets").glob("*.csv"))), 1)

    def test_source_tampering_rejected_before_archival(self):
        with self.csv.open("a") as out:
            out.write("\n")
        with self.assertRaisesRegex(ValueError, "matches recorded SHA256"):
            freeze_source(self.home, "BTCUSDT", self.sha)

    def test_archived_bytes_tampering_refused(self):
        freeze_source(self.home, "BTCUSDT", self.sha)
        archived = self.home / "datasets" / (self.sha + ".csv")
        archived.write_bytes(b"forged research data")
        with self.assertRaisesRegex(ValueError, "modified"):
            freeze_source(self.home, "BTCUSDT", self.sha)


if __name__ == "__main__":
    unittest.main()
