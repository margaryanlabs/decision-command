"""Synthetic mathematical regression tests; no real financial evidence."""
import unittest

from research.financial_frontier_lab.e3_statistical_gates import (
    StatisticalGateError, descriptive_event_comparison,
    holm_bonferroni, wilson_interval,
)


class TestStatisticalGates(unittest.TestCase):
    def test_wilson_zero_events(self):
        interval = wilson_interval(0, 10)
        self.assertEqual(interval["lower"], 0.0)
        self.assertGreater(interval["upper"], 0)

    def test_wilson_all_events(self):
        interval = wilson_interval(10, 10)
        self.assertLess(interval["lower"], 1)
        self.assertEqual(interval["upper"], 1.0)

    def test_holm_stops_after_first_failure(self):
        result = holm_bonferroni([.01, .03, .04], alpha=.05)
        self.assertEqual(result["reject"], [True, False, False])

    def test_holm_keeps_original_order(self):
        result = holm_bonferroni([.8, .001, .02], alpha=.05)
        self.assertEqual(result["reject"], [False, True, True])

    def test_descriptive_not_claim(self):
        result = descriptive_event_comparison([
            {"imbalance": .8, "event": 1},
            {"imbalance": .9, "event": 0},
            {"imbalance": .1, "event": 0},
            {"imbalance": .2, "event": 0},
        ], imbalance_cutoff=.5)
        self.assertEqual(result["risk_difference"], .5)
        self.assertFalse(result["scientific_discovery"])
        self.assertFalse(result["dependence_adjusted"])

    def test_invalid_p_value_rejected(self):
        with self.assertRaises(StatisticalGateError):
            holm_bonferroni([float("nan")])

    def test_empty_group_rejected(self):
        with self.assertRaises(StatisticalGateError):
            descriptive_event_comparison([{"imbalance": .9, "event": 1}],
                                         imbalance_cutoff=.5)


if __name__ == "__main__":
    unittest.main()
