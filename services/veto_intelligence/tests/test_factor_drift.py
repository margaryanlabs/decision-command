import unittest
from decimal import Decimal

from veto_intelligence.decision_factor_attribution import FactorAttribution, FactorHealth
from veto_intelligence.factor_drift import FactorDriftState, assess_factor_drift


class FactorDriftTests(unittest.TestCase):
    def attr(self, factor, accuracy, aligned, health):
        return FactorAttribution(
            factor=factor,
            n=100,
            mean_signed_contribution=Decimal("0.1"),
            mean_realized_net_bps=Decimal("1"),
            aligned_edge_bps=Decimal(aligned),
            adverse_edge_bps=Decimal("0.5"),
            directional_accuracy=Decimal(accuracy),
            health=health,
        )

    def test_stable_factor_remains_stable(self):
        result = assess_factor_drift(
            baseline=self.attr("liquidity", "0.70", "2.0", FactorHealth.EDGE_CREATING),
            recent=self.attr("liquidity", "0.68", "1.9", FactorHealth.EDGE_CREATING),
        )
        self.assertEqual(result.state, FactorDriftState.STABLE)

    def test_accuracy_degradation_moves_to_watch(self):
        result = assess_factor_drift(
            baseline=self.attr("macro", "0.70", "2.0", FactorHealth.EDGE_CREATING),
            recent=self.attr("macro", "0.58", "1.7", FactorHealth.NEUTRAL),
        )
        self.assertEqual(result.state, FactorDriftState.WATCH)
        self.assertIn("DIRECTIONAL_ACCURACY_DEGRADED", result.reason_codes)

    def test_edge_destroying_recent_factor_is_quarantined(self):
        result = assess_factor_drift(
            baseline=self.attr("event_risk", "0.70", "2.0", FactorHealth.EDGE_CREATING),
            recent=self.attr("event_risk", "0.30", "0.2", FactorHealth.EDGE_DESTROYING),
        )
        self.assertEqual(result.state, FactorDriftState.QUARANTINE)
        self.assertIn("RECENT_FACTOR_EDGE_DESTROYING", result.reason_codes)

    def test_mismatched_factor_rejected(self):
        with self.assertRaises(ValueError):
            assess_factor_drift(
                baseline=self.attr("macro", "0.7", "1", FactorHealth.EDGE_CREATING),
                recent=self.attr("liquidity", "0.7", "1", FactorHealth.EDGE_CREATING),
            )


if __name__ == "__main__":
    unittest.main()
