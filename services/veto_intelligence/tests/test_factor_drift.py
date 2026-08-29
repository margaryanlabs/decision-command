import unittest

from veto_intelligence.factor_attribution import FactorAttribution, FactorHealth
from veto_intelligence.factor_drift import FactorDriftState, assess_factor_drift


class FactorDriftTests(unittest.TestCase):
    def attribution(
        self,
        *,
        accuracy: float = 0.70,
        aligned: float = 3.0,
        adverse: float = 1.0,
        health: FactorHealth = FactorHealth.EDGE_CREATING,
        factor: str = "microstructure",
        regime: str = "TREND",
        strategy: str = "s1",
    ) -> FactorAttribution:
        return FactorAttribution(
            factor=factor,
            market_regime=regime,
            strategy_id=strategy,
            n=40,
            mean_signed_contribution=10.0,
            mean_realized_net_edge_bps=2.0,
            aligned_edge_bps=aligned,
            adverse_edge_bps=adverse,
            directional_accuracy=accuracy,
            health=health,
        )

    def test_stable_factor_remains_stable_and_non_authoritative(self):
        result = assess_factor_drift(
            baseline=self.attribution(),
            recent=self.attribution(accuracy=0.68, aligned=2.8, adverse=1.1),
        )
        self.assertEqual(result.state, FactorDriftState.STABLE)
        self.assertFalse(result.grants_weight_mutation_authority)
        self.assertFalse(result.grants_execution_authority)

    def test_moderate_accuracy_drop_is_watch(self):
        result = assess_factor_drift(
            baseline=self.attribution(accuracy=0.75),
            recent=self.attribution(accuracy=0.63),
        )
        self.assertEqual(result.state, FactorDriftState.WATCH)
        self.assertIn("DIRECTIONAL_ACCURACY_DEGRADED", result.reason_codes)

    def test_edge_destroying_recent_window_is_quarantine_candidate_only(self):
        result = assess_factor_drift(
            baseline=self.attribution(),
            recent=self.attribution(
                accuracy=0.30,
                aligned=1.0,
                adverse=4.0,
                health=FactorHealth.EDGE_DESTROYING,
            ),
        )
        self.assertEqual(result.state, FactorDriftState.QUARANTINE_CANDIDATE)
        self.assertIn("RECENT_FACTOR_EDGE_DESTROYING", result.reason_codes)
        self.assertFalse(result.grants_weight_mutation_authority)
        self.assertFalse(result.grants_execution_authority)

    def test_adverse_edge_surge_can_trigger_quarantine_candidate(self):
        result = assess_factor_drift(
            baseline=self.attribution(adverse=0.5),
            recent=self.attribution(adverse=1.6),
        )
        self.assertEqual(result.state, FactorDriftState.QUARANTINE_CANDIDATE)
        self.assertIn("ADVERSE_EDGE_SURGED", result.reason_codes)

    def test_lost_edge_status_is_watch(self):
        result = assess_factor_drift(
            baseline=self.attribution(health=FactorHealth.EDGE_CREATING),
            recent=self.attribution(health=FactorHealth.NEUTRAL),
        )
        self.assertEqual(result.state, FactorDriftState.WATCH)
        self.assertIn("FACTOR_LOST_EDGE_STATUS", result.reason_codes)

    def test_insufficient_window_stays_insufficient(self):
        result = assess_factor_drift(
            baseline=self.attribution(health=FactorHealth.INSUFFICIENT),
            recent=self.attribution(),
        )
        self.assertEqual(result.state, FactorDriftState.INSUFFICIENT)
        self.assertIn("INSUFFICIENT_FACTOR_SAMPLE", result.reason_codes)

    def test_segment_mismatch_is_rejected(self):
        with self.assertRaises(ValueError):
            assess_factor_drift(
                baseline=self.attribution(strategy="s1"),
                recent=self.attribution(strategy="s2"),
            )

    def test_invalid_threshold_order_is_rejected(self):
        with self.assertRaises(ValueError):
            assess_factor_drift(
                baseline=self.attribution(),
                recent=self.attribution(),
                watch_accuracy_drop=0.20,
                quarantine_accuracy_drop=0.10,
            )
        with self.assertRaises(ValueError):
            assess_factor_drift(
                baseline=self.attribution(),
                recent=self.attribution(),
                watch_edge_drop_bps=-0.1,
            )


if __name__ == "__main__":
    unittest.main()
