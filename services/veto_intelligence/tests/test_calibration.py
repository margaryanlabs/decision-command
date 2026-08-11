import unittest

from veto_intelligence.calibration import classify_calibration, summarize_group, wilson_interval


class CalibrationTests(unittest.TestCase):
    def test_wilson_interval_is_conservative(self):
        low, high = wilson_interval(60, 100)
        self.assertIsNotNone(low)
        self.assertIsNotNone(high)
        assert low is not None and high is not None
        self.assertLess(low, 0.60)
        self.assertGreater(high, 0.60)
        self.assertGreater(low, 0.49)

    def test_small_sample_is_never_promoted(self):
        status, eligible = classify_calibration(n=29, direction="long", mean_edge_bps=20, wilson_low=.60, p10_edge_bps=-5)
        self.assertEqual(status, "INSUFFICIENT")
        self.assertFalse(eligible)

    def test_neutral_is_observed_only(self):
        status, eligible = classify_calibration(n=200, direction="neutral", mean_edge_bps=None, wilson_low=None, p10_edge_bps=None)
        self.assertEqual(status, "OBSERVED")
        self.assertFalse(eligible)

    def test_directional_group_can_become_eligible(self):
        row = summarize_group(
            action="SETUP_OBSERVABLE",
            direction="long",
            horizon="5m",
            edges=[10.0] * 70 + [-5.0] * 30,
            abs_moves=[10.0] * 70 + [5.0] * 30,
            correctness=[True] * 70 + [False] * 30,
        )
        self.assertEqual(row.n, 100)
        self.assertEqual(row.hit_rate, .70)
        self.assertIsNotNone(row.mean_edge_bps)
        assert row.mean_edge_bps is not None
        self.assertGreater(row.mean_edge_bps, 0)
        self.assertIsNotNone(row.wilson_low)
        assert row.wilson_low is not None
        self.assertGreater(row.wilson_low, .52)
        self.assertEqual(row.status, "ELIGIBLE")
        self.assertTrue(row.eligible_for_review)

    def test_bad_tail_blocks_immediate_eligibility(self):
        status, eligible = classify_calibration(n=150, direction="short", mean_edge_bps=6, wilson_low=.60, p10_edge_bps=-45)
        self.assertEqual(status, "PROMISING")
        self.assertFalse(eligible)


if __name__ == "__main__":
    unittest.main()
