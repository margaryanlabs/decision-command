"""Visible synthetic DEV checks for the existing ridge challenger."""
import unittest
import numpy as np
from veto_research.study import Protocol, train_challenger, challenger_diagnostics


def fixture():
    rng = np.random.default_rng(20261201)
    changes = rng.normal(.0005, .004, 4000)
    prices = 100 * np.exp(np.cumsum(changes))
    start, step = 1790000000000, 3600000
    bars = []
    for i, close in enumerate(prices):
        opening = float(prices[i-1]) if i else 100.
        close = float(close)
        bars.append((start+i*step, start+(i+1)*step, opening,
                     max(opening,close), min(opening,close), close, 1.))
    return bars, []


class ChallengerDiagnostics(unittest.TestCase):
    def test_original_holdout_reconciles(self):
        bars, funding = fixture()
        model = train_challenger(bars, funding)
        result = challenger_diagnostics(bars, funding)
        self.assertEqual(result["holdout_n"], model["evaluation"]["holdout_count"])
        self.assertAlmostEqual(result["brier"], model["evaluation"]["brier"], places=12)
        self.assertAlmostEqual(result["baseline_brier"], model["evaluation"]["baseline_brier"], places=12)
        self.assertEqual(sum(b["n"] for b in result["calibration_bins"]), result["holdout_n"])
        self.assertGreaterEqual(result["log_loss"], 0)
        self.assertLessEqual(result["stress"]["positive_rate"], result["observed_positive_rate"])
        self.assertFalse(result["calibration_established"])
        self.assertFalse(result["independent_holdout_verified"])
        self.assertFalse(result["promotion_authorized"])
        self.assertFalse(result["grants_execution_authority"])

    def test_holdout_change_does_not_change_fitted_weights(self):
        bars, funding = fixture()
        first = train_challenger(bars, funding)
        changed = list(bars)
        for i in range(len(bars)*4//5, len(bars)):
            t, end, o, high, low, close, volume = bars[i]
            multiplier = 1.05 if i%2 else .95
            changed[i] = (t,end,o*multiplier,high*multiplier,low*multiplier,close*multiplier,volume)
        second = train_challenger(changed, funding)
        self.assertEqual(first["parameters"], second["parameters"])
        self.assertEqual(first["evaluation"]["train_count"], second["evaluation"]["train_count"])

    def test_reproducible_and_zero_stress(self):
        bars, funding = fixture()
        cfg = Protocol(stress_bps=0.)
        result = challenger_diagnostics(bars, funding, cfg)
        self.assertEqual(result, challenger_diagnostics(bars, funding, cfg))
        self.assertAlmostEqual(result["stress"]["brier_fixed_predictions"], result["brier"], places=12)
        self.assertEqual(result["stress"]["positive_rate"], result["observed_positive_rate"])

    def test_insufficient_data_rejected(self):
        bars, funding = fixture()
        with self.assertRaises(ValueError):
            challenger_diagnostics(bars[:30], funding)
