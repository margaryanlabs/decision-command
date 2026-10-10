"""Synthetic baseline/falsification tests; no verified market results."""
import unittest

from research.financial_frontier_lab.e3_baseline_falsification import (
    BenchmarkError, compare_frozen_predictions, constant_base_rate_baseline,
)


class TestBaselineFalsification(unittest.TestCase):
    def test_worse_candidate_rejected(self):
        report = compare_frozen_predictions([0, 1, 0, 1, 0, 1],
            [.9, .1, .9, .1, .9, .1], [.2, .8, .2, .8, .2, .8],
            block_length=2, replications=100, seed=1)
        self.assertEqual(report["falsification_status"], "NOT_SUPPORTED_VS_BASELINE")
        self.assertFalse(report["scientific_discovery"])

    def test_better_candidate_still_unconfirmed(self):
        report = compare_frozen_predictions([0, 1, 0, 1, 0, 1],
            [.1, .9, .1, .9, .1, .9], [.5] * 6,
            block_length=2, replications=100, seed=1)
        self.assertEqual(report["falsification_status"],
                         "BETTER_DESCRIPTIVELY_NOT_CONFIRMED")
        self.assertFalse(report["independent_replication_verified"])

    def test_training_base_rate_only(self):
        self.assertEqual(constant_base_rate_baseline([0, 0, 1, 0], 3),
                         [.25, .25, .25])

    def test_mismatched_lengths_rejected(self):
        with self.assertRaises(BenchmarkError):
            compare_frozen_predictions([0] * 6, [.1] * 5, [.2] * 6,
                                       block_length=2, replications=100)

    def test_invalid_probability_rejected(self):
        with self.assertRaises(BenchmarkError):
            compare_frozen_predictions([0] * 6, [1.1] * 6, [.2] * 6,
                                       block_length=2, replications=100)

    def test_invalid_training_labels_rejected(self):
        with self.assertRaises(BenchmarkError):
            constant_base_rate_baseline([0, 2], 3)


if __name__ == "__main__":
    unittest.main()
