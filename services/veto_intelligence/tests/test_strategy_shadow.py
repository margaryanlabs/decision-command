import unittest

from veto_intelligence.strategy_lab import DEFAULT_STRATEGIES, evaluate_strategy
from veto_intelligence.strategy_shadow import generate_strategy_shadow_signal
from veto_intelligence.strategy_shadow_runner import qualify_prospective_strategy


class StrategyShadowTests(unittest.TestCase):
    def spec(self, strategy_id):
        return next(row for row in DEFAULT_STRATEGIES if row.strategy_id == strategy_id)

    def test_trend_shadow_signal_uses_observed_directional_features(self):
        signal = generate_strategy_shadow_signal(
            self.spec("trend-follow-v1"),
            regime="TREND",
            data_quality=92.0,
            features={"return_bps": 24.0, "order_flow_imbalance": 0.6, "microprice_edge_bps": 8.0},
        )
        self.assertEqual(signal.signal, "LONG")
        self.assertGreater(signal.score, 50)

    def test_mean_reversion_reverses_short_term_dislocation(self):
        signal = generate_strategy_shadow_signal(
            self.spec("mean-reversion-v1"),
            regime="RANGE",
            data_quality=90.0,
            features={"return_bps": 28.0, "microprice_edge_bps": 7.0, "liquidity_vacuum_z": 0.2},
        )
        self.assertEqual(signal.signal, "SHORT")

    def test_funding_basis_is_contrarian_to_extreme_positive_carry(self):
        signal = generate_strategy_shadow_signal(
            self.spec("funding-basis-v1"),
            regime="RANGE",
            data_quality=90.0,
            features={"funding_z": 2.2, "basis_z": 1.6, "oi_shock_z": 1.2},
        )
        self.assertEqual(signal.signal, "SHORT")

    def test_observed_track_record_remains_shadow_only(self):
        candidate = evaluate_strategy(
            self.spec("trend-follow-v1"),
            regime="TREND",
            regime_confidence=0.85,
            data_quality=92.0,
            source_independence=0.85,
            event_risk=0.10,
            red_team_disagreement=0.10,
            sample_status="OBSERVED",
        )
        self.assertEqual(candidate.state, "SHADOW_ONLY")

    def test_qualified_requires_large_positive_prospective_sample(self):
        summary = qualify_prospective_strategy([10.0] * 120, [True] * 90 + [False] * 30)
        self.assertEqual(summary["sample_status"], "QUALIFIED")
        self.assertEqual(summary["prospective_samples"], 120)

    def test_recent_edge_decay_overrides_old_positive_history(self):
        edges = [12.0] * 40 + [-8.0] * 20
        hits = [True] * 40 + [False] * 20
        summary = qualify_prospective_strategy(edges, hits)
        self.assertEqual(summary["sample_status"], "DECAYED")

    def test_small_sample_never_qualifies(self):
        summary = qualify_prospective_strategy([20.0] * 29, [True] * 29)
        self.assertEqual(summary["sample_status"], "INSUFFICIENT")


if __name__ == "__main__":
    unittest.main()
