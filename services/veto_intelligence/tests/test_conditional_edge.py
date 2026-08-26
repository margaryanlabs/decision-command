import unittest

from veto_intelligence.conditional_edge import (
    ConditionalObservation,
    EdgeCondition,
    evaluate_conditional_edge,
)


class ConditionalEdgeTests(unittest.TestCase):
    def observations(self, *, n=240, edge=12.0, regime="TREND"):
        rows = []
        for index in range(n):
            gross = -6.0 if index % 5 == 0 else edge + 4.0
            rows.append(
                ConditionalObservation(
                    observation_id=f"o-{index}",
                    regime=regime,
                    features={"funding_z": -2.2, "oi_shock_z": 1.1, "spot_confirmation": 0.8},
                    forward_return_bps=gross,
                    direction="LONG",
                    estimated_cost_bps=2.0,
                    period="2025-H1" if index < n // 2 else "2025-H2",
                )
            )
        return rows

    def test_positive_post_cost_edge_can_be_high_confidence(self) -> None:
        result = evaluate_conditional_edge(
            self.observations(),
            conditions=(
                EdgeCondition("funding_z", maximum=-1.5),
                EdgeCondition("oi_shock_z", minimum=0.8),
            ),
            regimes=("TREND",),
            minimum_sample=50,
        )
        self.assertTrue(result.available)
        self.assertGreater(result.mean_edge_bps or 0, 0)
        self.assertEqual(result.sample_size, 240)
        self.assertEqual(result.confidence, "HIGH")
        self.assertGreater(result.profit_factor or 0, 1)

    def test_small_conditional_slice_is_suppressed(self) -> None:
        result = evaluate_conditional_edge(
            self.observations(n=20),
            conditions=(EdgeCondition("funding_z", maximum=-1.5),),
            minimum_sample=50,
        )
        self.assertFalse(result.available)
        self.assertEqual(result.confidence, "INSUFFICIENT_SAMPLE")

    def test_regime_filter_prevents_cross_regime_blending(self) -> None:
        rows = self.observations(n=100, edge=12.0, regime="TREND") + self.observations(n=100, edge=-20.0, regime="EVENT")
        result = evaluate_conditional_edge(
            rows,
            conditions=(EdgeCondition("spot_confirmation", minimum=0.5),),
            regimes=("TREND",),
            minimum_sample=50,
        )
        self.assertEqual(result.sample_size, 100)
        self.assertGreater(result.mean_edge_bps or 0, 0)
        self.assertEqual(result.regimes, ("TREND",))

    def test_excessive_condition_count_is_rejected(self) -> None:
        with self.assertRaises(ValueError):
            evaluate_conditional_edge(
                self.observations(),
                conditions=tuple(EdgeCondition(f"x-{i}") for i in range(7)),
            )


if __name__ == "__main__":
    unittest.main()
