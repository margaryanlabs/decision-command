import math
import unittest
from veto_research.cross_market import metrics, build, STEP
from test_cross_market import closes, END


class CrossMarketNumericBoundaryTests(unittest.TestCase):
    def test_orthogonal_log_return_sequences(self):
        for hours in (24, 48):
            a, b = {}, {}
            x = y = 0
            for i in range(hours+1):
                t = END-(hours-i)*STEP
                a[t], b[t] = 100*math.exp(x), 100*math.exp(y)
                x += (0.01, -0.01, 0.01, -0.01)[i%4]
                y += (0.01, 0.01, -0.01, -0.01)[i%4]
            result = metrics(a, b, END, hours)
            self.assertAlmostEqual(result['correlation'], 0, places=12)
            self.assertAlmostEqual(result['direction_agreement'], 0.5)
            self.assertAlmostEqual(result['relative_return_pp'], 0)

    def test_known_relative_return_and_swap(self):
        a = {t:100 for t in closes()}
        b = dict(a)
        a[END], b[END] = 110, 80
        result = metrics(a,b,END,24)
        reverse = metrics(b,a,END,24)
        self.assertAlmostEqual(result['left_return_pct'], 10)
        self.assertAlmostEqual(result['right_return_pct'], -20)
        self.assertAlmostEqual(result['relative_return_pp'], 30)
        self.assertAlmostEqual(reverse['relative_return_pp'], -30)
        self.assertAlmostEqual(result['correlation'], reverse['correlation'])

    def test_invalid_window_and_clock_fail_closed(self):
        for end, hours in ((END,24.0),(0,24),(4102444800000+STEP,24),
                           (1000000000000//STEP*STEP+STEP,48)):
            series = {end-i*STEP:100 for i in range(49)}
            with self.subTest(end=end,hours=hours), self.assertRaises(ValueError):
                metrics(series,series,end,hours)

    def test_oversized_close_rejected_as_value_error(self):
        series = closes()
        series[END] = 10**400
        with self.assertRaises(ValueError):
            metrics(series,closes(),END,24)

    def test_build_rejects_invalid_clock_before_reading_series(self):
        for end, cutoff in ((0,1),(4102444800000,4102444800001)):
            with self.subTest(end=end,cutoff=cutoff), self.assertRaises(ValueError):
                build('BTCUSDT',end,cutoff,{})

    def test_near_constant_returns_do_not_report_correlation(self):
        tiny = {t:100*math.exp(i%2*1e-14) for i,t in enumerate(closes())}
        self.assertIsNone(metrics(closes(),tiny,END,24)['correlation'])
