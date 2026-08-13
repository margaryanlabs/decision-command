import unittest

from veto_intelligence.outcome_resolver import forward_return_bps


class OutcomeResolverTests(unittest.TestCase):
    def test_forward_return_bps_positive_and_negative(self):
        self.assertAlmostEqual(forward_return_bps(100.0, 101.0), 100.0)
        self.assertAlmostEqual(forward_return_bps(100.0, 99.0), -100.0)

    def test_forward_return_rejects_non_positive_prices(self):
        with self.assertRaises(ValueError):
            forward_return_bps(0.0, 100.0)
