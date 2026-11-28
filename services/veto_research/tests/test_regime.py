import math
import unittest
from veto_research.regime import evaluate, STEP

BASE = 1800000000000 // STEP * STEP
EVIDENCE = "a" * 64


def bars(closes, volumes=None):
    return [(BASE+i*STEP, BASE+(i+1)*STEP, p, p+1, p-1, p,
             10 if volumes is None else volumes[i]) for i,p in enumerate(closes)]


class RegimeTests(unittest.TestCase):
    def test_up_down_and_structure(self):
        for prices, trend, structure in ((list(range(100,149)),"TREND_UP","HIGHER_HIGH_HIGHER_LOW"),
                                         (list(range(149,100,-1)),"TREND_DOWN","LOWER_HIGH_LOWER_LOW")):
            out = evaluate(bars(prices), EVIDENCE)
            self.assertEqual(out["trend"], trend)
            self.assertEqual(out["structure"], structure)
            self.assertAlmostEqual(out["efficiency_24h"], 1)

    def test_flat_and_range(self):
        self.assertEqual(evaluate(bars([100]*49), EVIDENCE)["trend"], "FLAT")
        out = evaluate(bars([100+i%2 for i in range(49)]), EVIDENCE)
        self.assertEqual(out["trend"], "RANGE_LIKE")
        self.assertEqual(out["structure"], "INSIDE_OR_EQUAL")
        self.assertAlmostEqual(out["efficiency_24h"], 0)

    def test_expanding_volatility_and_volume(self):
        prices = [100+i%2 for i in range(25)]+[100+10*(i%2) for i in range(24)]
        out = evaluate(bars(prices,[10]*25+[30]*24), EVIDENCE)
        self.assertEqual(out["volatility_state"], "EXPANDING")
        self.assertGreater(out["volatility_ratio"], 1.5)
        self.assertEqual(out["relative_base_volume"], 3)
        self.assertEqual(out["liquidity_status"], "NOT_MEASURED")
        self.assertFalse(out["grants_execution_authority"])
        self.assertEqual(out["decision"], "WAIT")

    def test_zero_baselines_are_not_infinite(self):
        out = evaluate(bars([100]*25+[101]*24,[0]*25+[10]*24), EVIDENCE)
        self.assertIsNone(out["volatility_ratio"])
        self.assertIsNone(out["relative_base_volume"])
        self.assertEqual(out["volatility_state"], "BASELINE_ZERO")

    def test_invalid_input(self):
        good = bars([100]*49)
        for bad in (good[:-1],good[:30]+good[31:]+[good[-1]],good[:-1]+[(*good[-1][:-1],float("nan"))],
                    good[:-1]+[(*good[-1][:-1],True)]):
            with self.assertRaises(ValueError):
                evaluate(bad,EVIDENCE)
        with self.assertRaises(ValueError):
            evaluate(good,"bad")


if __name__ == "__main__":
    unittest.main()
