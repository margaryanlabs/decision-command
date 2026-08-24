import unittest
from decimal import Decimal

from veto_intelligence.decision_factor_attribution import (
    FactorContribution,
    FactorHealth,
    attribute_decision_factors,
)


class DecisionFactorAttributionTests(unittest.TestCase):
    def row(self, decision_id, factor, contribution, realized, regime="TREND", asset="BTC"):
        return FactorContribution(
            decision_id,
            factor,
            Decimal("1"),
            Decimal(contribution),
            Decimal(realized),
            regime,
            asset,
        )

    def test_edge_creating_factor_is_identified(self):
        rows = tuple(
            self.row(str(i), "liquidity", "1", "2") for i in range(24)
        ) + tuple(
            self.row(f"n{i}", "liquidity", "-1", "-1") for i in range(16)
        )
        report = attribute_decision_factors(rows, minimum_n=30)
        liquidity = report.factors[0]
        self.assertEqual(liquidity.health, FactorHealth.EDGE_CREATING)
        self.assertEqual(liquidity.directional_accuracy, Decimal("1"))
        self.assertEqual(report.strongest_edge_factor, "liquidity")

    def test_edge_destroying_factor_is_identified(self):
        rows = tuple(
            self.row(str(i), "event_risk", "1", "-2") for i in range(35)
        ) + tuple(
            self.row(f"x{i}", "event_risk", "1", "2") for i in range(5)
        )
        report = attribute_decision_factors(rows, minimum_n=30)
        event = report.factors[0]
        self.assertEqual(event.health, FactorHealth.EDGE_DESTROYING)
        self.assertLessEqual(event.directional_accuracy, Decimal("0.45"))
        self.assertEqual(report.weakest_edge_factor, "event_risk")

    def test_small_sample_is_insufficient(self):
        rows = tuple(self.row(str(i), "macro", "1", "1") for i in range(10))
        report = attribute_decision_factors(rows, minimum_n=30)
        self.assertEqual(report.factors[0].health, FactorHealth.INSUFFICIENT)
        self.assertIsNone(report.strongest_edge_factor)
        self.assertIsNone(report.weakest_edge_factor)

    def test_empty_input_is_rejected(self):
        with self.assertRaises(ValueError):
            attribute_decision_factors(())


if __name__ == "__main__":
    unittest.main()
