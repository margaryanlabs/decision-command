"""Synthetic JSONL engineering tests only; not real market evidence."""
import json
import tempfile
import unittest
from pathlib import Path

from research.financial_frontier_lab.e3_archive_inspector import (
    ArchiveError, inspect_archive,
)


class TestArchiveInspector(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        root = Path(self.temp.name)
        self.snapshot = root / "snapshot.json"
        self.deltas = root / "deltas.jsonl"
        self.snapshot.write_text(json.dumps({"lastUpdateId": 100,
            "bids": [["99", "1"]], "asks": [["101", "1"]]}))
        self.event = {"U": 101, "u": 101, "pu": 100, "b": [], "a": []}
        self.write_events([self.event])

    def write_events(self, events):
        self.deltas.write_text("".join(json.dumps(x) + "\n" for x in events))

    def test_success_still_explicitly_not_scientific_evidence(self):
        result = inspect_archive(self.snapshot, self.deltas)
        self.assertEqual(result["events_applied"], 1)
        self.assertFalse(result["scientific_discovery"])
        self.assertFalse(result["licensed_archive_verified"])

    def test_gap_rejected(self):
        self.write_events([{**self.event, "U": 102, "u": 102}])
        with self.assertRaises(ArchiveError):
            inspect_archive(self.snapshot, self.deltas)

    def test_empty_rejected(self):
        self.write_events([])
        with self.assertRaises(ArchiveError):
            inspect_archive(self.snapshot, self.deltas)

    def test_invalid_json_rejected(self):
        self.deltas.write_text("{not json}\n")
        with self.assertRaises(ArchiveError):
            inspect_archive(self.snapshot, self.deltas)

    def test_event_limit(self):
        with self.assertRaises(ArchiveError):
            inspect_archive(self.snapshot, self.deltas, max_events=0)


if __name__ == "__main__":
    unittest.main()
