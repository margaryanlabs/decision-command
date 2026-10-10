"""Synthetic block bootstrap regression tests, not market validation."""
import unittest

from research.financial_frontier_lab.e3_dependence_bootstrap import (
    DependenceError, paired_moving_block_bootstrap,
)


class TestDependenceBootstrap(unittest.TestCase):
    def test_constant_improvement_exact(self):
        out = paired_moving_block_bootstrap([0.2] * 12, [0.5] * 12,
                                            block_length=3, replications=100, seed=7)
        self.assertAlmostEqual(out["observed_mean_loss_improvement"], .3)
        self.assertAlmostEqual(out["exploratory_interval"][0], .3)
        self.assertFalse(out["scientific_discovery"])

    def test_deterministic_seed(self):
        args = dict(block_length=3, replications=100, seed=123)
        a = paired_moving_block_bootstrap([.1, .3, .2, .5, .4, .3],
                                          [.2, .2, .4, .4, .3, .4], **args)
        b = paired_moving_block_bootstrap([.1, .3, .2, .5, .4, .3],
                                          [.2, .2, .4, .4, .3, .4], **args)
        self.assertEqual(a, b)

    def test_mismatched_lengths_rejected(self):
        with self.assertRaises(DependenceError):
            paired_moving_block_bootstrap([1] * 5, [1] * 4,
                                          block_length=2, replications=100)

    def test_bad_block_rejected(self):
        with self.assertRaises(DependenceError):
            paired_moving_block_bootstrap([1] * 5, [1] * 5,
                                          block_length=1, replications=100)

    def test_nan_rejected(self):
        with self.assertRaises(DependenceError):
            paired_moving_block_bootstrap([1, 1, float("nan"), 1],
                                          [1] * 4, block_length=2, replications=100)

    def test_overflow_rejected(self):
        with self.assertRaises(DependenceError):
            paired_moving_block_bootstrap([-1e308] * 4, [1e308] * 4,
                                          block_length=2, replications=100)


if __name__ == "__main__":
    unittest.main()
