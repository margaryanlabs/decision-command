import math
import unittest
from veto_research.regime import evaluate, STEP
from test_regime import bars, EVIDENCE


class RegimeNumericBoundaryTests(unittest.TestCase):
    def test_sample_log_volatility_matches_analytic_alternating_series(self):
        prices = [100 * (2 if i % 2 else 1) for i in range(49)]
        result = evaluate(bars(prices), EVIDENCE)
        expected = 100 * math.log(2) * math.sqrt(24 / 23)
        self.assertAlmostEqual(result['current_hourly_vol_pct'], expected, places=12)
        self.assertAlmostEqual(result['previous_hourly_vol_pct'], expected, places=12)
        self.assertAlmostEqual(result['volatility_ratio'], 1.0)

    def test_out_of_range_clocks_fail_closed(self):
        for start in (0, 4102444800000):
            sample = [(start+i*STEP, start+(i+1)*STEP, *row[2:])
                      for i, row in enumerate(bars([100]*49))]
            with self.subTest(start=start), self.assertRaises(ValueError):
                evaluate(sample, EVIDENCE)

    def test_oversized_numeric_input_is_value_error(self):
        for index in range(2, 7):
            sample = bars([100]*49)
            row = list(sample[0])
            row[index] = 10**400
            sample[0] = row
            with self.subTest(index=index), self.assertRaises(ValueError):
                evaluate(sample, EVIDENCE)

    def test_aggregate_volume_overflow_is_value_error(self):
        with self.assertRaises(ValueError):
            evaluate(bars([100]*49, [1e308]*49), EVIDENCE)

    def test_malformed_bar_fails_with_value_error(self):
        sample = bars([100]*49)
        sample[0] = None
        with self.assertRaises(ValueError):
            evaluate(sample, EVIDENCE)
