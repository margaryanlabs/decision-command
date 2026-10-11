"""Synthetic chronological hypothesis tests: no empirical inference."""
import unittest
from research.financial_frontier_lab.e3_hypothesis_testing import (
    HypothesisError, fixed_threshold_evaluation, label_forward_absolute_move,
)


class TestHypothesisTesting(unittest.TestCase):
    def setUp(self):
        self.rows = [
            {"timestamp_utc": f"2026-01-01T00:0{i}:00Z",
             "mid": mid, "imbalance": imbalance, "spread_bps": 10}
            for i, (mid, imbalance) in enumerate([
                (100, .8), (103, .1), (103, .2), (103, .7), (100, .1)
            ])
        ]

    def test_nonoverlapping_labels(self):
        labeled = label_forward_absolute_move(self.rows, horizon=2, threshold=.02)
        self.assertEqual(len(labeled), 2)
        self.assertEqual([x["event"] for x in labeled], [1, 1])

    def test_descriptive_comparison_not_claim(self):
        labeled = label_forward_absolute_move(self.rows, horizon=1, threshold=.02)
        result = fixed_threshold_evaluation(labeled, imbalance_cutoff=.5)
        self.assertEqual(result["n"], 4)
        self.assertFalse(result["scientific_discovery"])

    def test_duplicate_time_rejected(self):
        self.rows[1]["timestamp_utc"] = self.rows[0]["timestamp_utc"]
        with self.assertRaises(HypothesisError):
            label_forward_absolute_move(self.rows, horizon=1, threshold=.01)

    def test_bad_imbalance_rejected(self):
        self.rows[0]["imbalance"] = 1.5
        with self.assertRaises(HypothesisError):
            label_forward_absolute_move(self.rows, horizon=1, threshold=.01)

    def test_empty_group_rejected(self):
        labeled = label_forward_absolute_move(self.rows, horizon=1, threshold=.02)
        with self.assertRaises(HypothesisError):
            fixed_threshold_evaluation(labeled, imbalance_cutoff=0)


if __name__ == "__main__":
    unittest.main()
