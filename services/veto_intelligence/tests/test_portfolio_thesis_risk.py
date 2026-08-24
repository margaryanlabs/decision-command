import unittest
from decimal import Decimal

from veto_intelligence.portfolio_thesis_risk import (
    PortfolioThesisAction,
    ThesisExposure,
    assess_portfolio_thesis_risk,
)


class PortfolioThesisRiskTests(unittest.TestCase):
    def test_blocks_hidden_single_thesis_concentration(self):
        result = assess_portfolio_thesis_risk(
            (
                ThesisExposure("p1", "BTC", Decimal("1"), frozenset({"risk_on", "liquidity"})),
                ThesisExposure("p2", "ETH", Decimal("1"), frozenset({"risk_on", "liquidity"})),
                ThesisExposure("p3", "SOL", Decimal("1"), frozenset({"risk_on"})),
                ThesisExposure("p4", "XAU", Decimal("1"), frozenset({"real_yields"})),
            ),
            block_threshold=Decimal("0.70"),
        )
        self.assertEqual(result.action, PortfolioThesisAction.BLOCK)
        self.assertEqual(result.risk_multiplier, Decimal("0"))
        self.assertIn("risk_on", result.reason_codes)

    def test_reduces_moderate_cluster(self):
        result = assess_portfolio_thesis_risk(
            (
                ThesisExposure("p1", "BTC", Decimal("1"), frozenset({"risk_on"})),
                ThesisExposure("p2", "ETH", Decimal("1"), frozenset({"risk_on"})),
                ThesisExposure("p3", "XAU", Decimal("1"), frozenset({"real_yields"})),
                ThesisExposure("p4", "DXY", Decimal("1"), frozenset({"usd"})),
            ),
            reduce_threshold=Decimal("0.45"),
            block_threshold=Decimal("0.70"),
        )
        self.assertEqual(result.action, PortfolioThesisAction.REDUCE)
        self.assertEqual(result.risk_multiplier, Decimal("0.50"))

    def test_rejects_duplicate_positions(self):
        with self.assertRaises(ValueError):
            assess_portfolio_thesis_risk(
                (
                    ThesisExposure("p1", "BTC", Decimal("1"), frozenset({"risk_on"})),
                    ThesisExposure("p1", "ETH", Decimal("1"), frozenset({"risk_on"})),
                )
            )


if __name__ == "__main__":
    unittest.main()
