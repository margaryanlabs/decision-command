"""Synthetic temporal embargo tests."""
import unittest
from research.financial_frontier_lab.e3_temporal_split import (
    TemporalSplitError, embargoed_split,
)


class TestTemporalSplit(unittest.TestCase):
    def setUp(self):
        self.rows = [
            {"start_utc": f"2026-01-01T00:{i:02d}:00Z",
             "end_utc": f"2026-01-01T00:{i+2:02d}:00Z", "event": i % 2}
            for i in range(8)
        ]

    def test_cross_boundary_excluded(self):
        result = embargoed_split(self.rows, cutoff_utc="2026-01-01T00:05:00Z")
        self.assertEqual(len(result["train"]), 4)
        self.assertEqual(len(result["excluded"]), 1)
        self.assertEqual(len(result["evaluation"]), 3)
        self.assertFalse(result["sealed_holdout_verified"])

    def test_embargo_excludes_near_cutoff(self):
        result = embargoed_split(self.rows, cutoff_utc="2026-01-01T00:05:00Z",
                                embargo_seconds=60)
        self.assertEqual(len(result["train"]), 3)
        self.assertEqual(len(result["evaluation"]), 2)

    def test_unordered_rejected(self):
        with self.assertRaises(TemporalSplitError):
            embargoed_split(list(reversed(self.rows)),
                            cutoff_utc="2026-01-01T00:05:00Z")

    def test_invalid_embargo_rejected(self):
        with self.assertRaises(TemporalSplitError):
            embargoed_split(self.rows, cutoff_utc="2026-01-01T00:05:00Z",
                            embargo_seconds=-1)

    def test_naive_timestamp_rejected(self):
        with self.assertRaises(TemporalSplitError):
            embargoed_split(self.rows, cutoff_utc="2026-01-01T00:05:00")


if __name__ == "__main__":
    unittest.main()
