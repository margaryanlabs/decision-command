import unittest
from decimal import Decimal

from veto_intelligence.cross_asset_dependency_graph import PropagatedImpact
from veto_intelligence.systemic_risk_gate import SystemicRiskAction, evaluate_systemic_risk


class SystemicRiskGateTests(unittest.TestCase):
    def test_blocks_large_adverse_shock(self) -> None:
        verdict = evaluate_systemic_risk(
            asset="BTC",
            impacts=(PropagatedImpact("BTC", Decimal("-0.8"), 1, ("DXY", "BTC")),),
        )
        self.assertEqual(verdict.action, SystemicRiskAction.BLOCK)
        self.assertEqual(verdict.risk_multiplier, Decimal("0"))

    def test_reduces_medium_adverse_shock(self) -> None:
        verdict = evaluate_systemic_risk(
            asset="ETH",
            impacts=(PropagatedImpact("ETH", Decimal("-0.5"), 2, ("DXY", "BTC", "ETH")),),
        )
        self.assertEqual(verdict.action, SystemicRiskAction.REDUCE)
        self.assertEqual(verdict.risk_multiplier, Decimal("0.5"))
        self.assertIn("SECOND_ORDER_CONTAGION", verdict.reason_codes)

    def test_positive_impact_does_not_create_adverse_block(self) -> None:
        verdict = evaluate_systemic_risk(
            asset="GOLD",
            impacts=(PropagatedImpact("GOLD", Decimal("0.8"), 1, ("REAL_YIELDS", "GOLD")),),
        )
        self.assertEqual(verdict.action, SystemicRiskAction.ALLOW)


if __name__ == "__main__":
    unittest.main()
