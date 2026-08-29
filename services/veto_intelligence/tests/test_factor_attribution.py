import unittest

from veto_intelligence.factor_attribution import (
    FactorHealth,
    FactorSample,
    build_factor_samples,
    signed_factor_contributions,
    summarize_factor_samples,
)


class FactorAttributionTests(unittest.TestCase):
    def test_penalty_factors_are_negated_before_attribution(self):
        signed = signed_factor_contributions({
            "microstructure": 25.0,
            "liquidity_penalty": 12.0,
            "event_penalty": 4.0,
            "portfolio_penalty": 3.0,
        })
        self.assertEqual(signed["microstructure"], 25.0)
        self.assertEqual(signed["liquidity_penalty"], -12.0)
        self.assertEqual(signed["event_penalty"], -4.0)
        self.assertEqual(signed["portfolio_penalty"], -3.0)

    def test_build_samples_preserves_research_identity(self):
        rows = build_factor_samples(
            factors={"microstructure": 20.0, "event_penalty": 5.0},
            realized_net_edge_bps=8.0,
            market_regime="TREND",
            strategy_id="trend-follow",
        )
        self.assertEqual(len(rows), 2)
        self.assertEqual(rows[0].market_regime, "TREND")
        self.assertEqual(rows[0].strategy_id, "trend-follow")

    def test_small_sample_is_insufficient(self):
        rows = tuple(
            FactorSample("microstructure", 20.0, 5.0, "TREND", "s1")
            for _ in range(10)
        )
        result = summarize_factor_samples(rows, minimum_sample=40)
        self.assertEqual(result.health, FactorHealth.INSUFFICIENT)
        self.assertFalse(result.grants_execution_authority)

    def test_consistently_aligned_factor_is_edge_creating(self):
        rows = tuple(
            FactorSample("microstructure", 20.0, 5.0, "TREND", "s1")
            for _ in range(40)
        )
        result = summarize_factor_samples(rows, minimum_sample=40)
        self.assertEqual(result.health, FactorHealth.EDGE_CREATING)
        self.assertEqual(result.directional_accuracy, 1.0)
        self.assertGreater(result.aligned_edge_bps, 0)
        self.assertFalse(result.grants_execution_authority)

    def test_consistently_wrong_factor_is_edge_destroying(self):
        rows = tuple(
            FactorSample("crowding", 20.0, -6.0, "RANGE", "s2")
            for _ in range(40)
        )
        result = summarize_factor_samples(rows, minimum_sample=40)
        self.assertEqual(result.health, FactorHealth.EDGE_DESTROYING)
        self.assertEqual(result.directional_accuracy, 0.0)
        self.assertGreater(result.adverse_edge_bps, 0)

    def test_mixed_factor_can_be_neutral(self):
        rows = tuple(
            FactorSample("macro", 10.0, 2.0 if i % 2 == 0 else -2.0, "MIXED", "s3")
            for i in range(40)
        )
        result = summarize_factor_samples(rows, minimum_sample=40)
        self.assertEqual(result.health, FactorHealth.NEUTRAL)

    def test_segment_mismatch_is_rejected(self):
        rows = (
            FactorSample("macro", 10.0, 2.0, "TREND", "s1"),
            FactorSample("macro", 10.0, 2.0, "RANGE", "s1"),
        )
        with self.assertRaises(ValueError):
            summarize_factor_samples(rows, minimum_sample=1)

    def test_invalid_summary_policy_is_rejected(self):
        row = (FactorSample("macro", 10.0, 2.0, "TREND", "s1"),)
        with self.assertRaises(ValueError):
            summarize_factor_samples(row, minimum_sample=0)
        with self.assertRaises(ValueError):
            summarize_factor_samples(row, minimum_directional_accuracy=0.49)
        with self.assertRaises(ValueError):
            summarize_factor_samples(row, minimum_aligned_edge_bps=-1.0)


if __name__ == "__main__":
    unittest.main()
