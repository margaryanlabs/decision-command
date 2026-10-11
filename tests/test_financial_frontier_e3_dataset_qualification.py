"""Synthetic catalog qualification tests only."""
import json
import tempfile
import unittest
from pathlib import Path

from research.financial_frontier_lab.e3_dataset_qualification import (
    QualificationError, qualify,
)


class TestQualification(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        root = Path(self.temp.name)
        self.snapshot = root / "snap.json"
        self.deltas = root / "updates.jsonl"
        self.snapshot.write_text(json.dumps({"lastUpdateId": 100,
            "bids": [["99", "1"]], "asks": [["101", "1"]]}))
        self.deltas.write_text(json.dumps({"U": 101, "u": 101, "pu": 100,
                                          "b": [], "a": []}) + "\n")
        self.entry = dict(dataset_id="synthetic-1", venue="synthetic",
                          instrument="TEST", start_utc="2026-01-01T00:00:00Z",
                          end_utc="2026-01-02T00:00:00Z",
                          snapshot_path=str(self.snapshot),
                          deltas_path=str(self.deltas))

    def test_pass_never_implies_research_qualification(self):
        report = qualify([self.entry])
        self.assertEqual(report["engineering_pass"], 1)
        self.assertEqual(report["qualified_for_research"], 0)
        self.assertFalse(report["datasets"][0]["licensed_use_verified"])

    def test_missing_file_reported_as_fail(self):
        self.entry["deltas_path"] = str(self.deltas) + "-missing"
        report = qualify([self.entry])
        self.assertEqual(report["engineering_fail"], 1)

    def test_duplicate_id_rejected(self):
        with self.assertRaises(QualificationError):
            qualify([self.entry, self.entry])

    def test_invalid_time_range_rejected(self):
        self.entry["end_utc"] = self.entry["start_utc"]
        with self.assertRaises(QualificationError):
            qualify([self.entry])

    def test_empty_catalog_rejected(self):
        with self.assertRaises(QualificationError):
            qualify([])


if __name__ == "__main__":
    unittest.main()
