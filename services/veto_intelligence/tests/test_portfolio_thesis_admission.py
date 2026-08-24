import unittest
from decimal import Decimal

from veto_intelligence.portfolio_thesis_admission import (
    PortfolioThesisAdmissionAction,
    evaluate_portfolio_thesis_admission,
)
from veto_intelligence.portfolio_thesis_risk import (
    PortfolioThesisAction,
    PortfolioThesisAssessment,
)


class PortfolioThesisAdmissionTests(unittest.TestCase):
    def test_blocks_invalidated_driver(self):
        concentration = PortfolioThesisAssessment(PortfolioThesisAction.ALLOW, Decimal("1"), (), ())
        result = evaluate_portfolio_thesis_admission(
            concentration=concentration,
            proposed_tags=frozenset({"risk_on"}),
            active_invalidated_tags=frozenset({"risk_on"}),
        )
        self.assertEqual(result.action, PortfolioThesisAdmissionAction.BLOCK)

    def test_stressed_driver_reduces_more_than_cluster(self):
        concentration = PortfolioThesisAssessment(
            PortfolioThesisAction.REDUCE,
            Decimal("0.50"),
            (),
            ("THESIS_CLUSTER_CONCENTRATION_REDUCE", "risk_on"),
        )
        result = evaluate_portfolio_thesis_admission(
            concentration=concentration,
            proposed_tags=frozenset({"risk_on"}),
            active_stressed_tags=frozenset({"risk_on"}),
        )
        self.assertEqual(result.action, PortfolioThesisAdmissionAction.REDUCE)
        self.assertEqual(result.risk_multiplier, Decimal("0.35"))

    def test_allows_clean_new_thesis(self):
        concentration = PortfolioThesisAssessment(PortfolioThesisAction.ALLOW, Decimal("1"), (), ())
        result = evaluate_portfolio_thesis_admission(
            concentration=concentration,
            proposed_tags=frozenset({"real_yields"}),
        )
        self.assertEqual(result.action, PortfolioThesisAdmissionAction.ALLOW)


if __name__ == "__main__":
    unittest.main()
