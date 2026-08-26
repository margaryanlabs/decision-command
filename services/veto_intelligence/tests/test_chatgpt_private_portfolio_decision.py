import asyncio
import unittest
from types import SimpleNamespace

from veto_intelligence.chatgpt_private_identity import PrivatePrincipal
from veto_intelligence.chatgpt_private_portfolio_decision import analyze_private_portfolio_trade
from veto_intelligence.portfolio_risk import PortfolioPosition, PortfolioState


class FakeRepository:
    def __init__(self, state):
        self.state = state

    async def load_latest(self, principal, *, portfolio_id):
        principal.require_scope("portfolio:read")
        return SimpleNamespace(
            portfolio_id=portfolio_id,
            source="test",
            observed_at="2026-08-26T00:00:00Z",
            state=self.state,
        )


def principal():
    return PrivatePrincipal("user-1", "tenant-1", ("portfolio:read",), 1, 9999999999)


class PrivatePortfolioDecisionTests(unittest.TestCase):
    def test_portfolio_limit_can_veto_positive_market_view(self):
        state = PortfolioState(
            100000,
            (PortfolioPosition("BTC", "BTC", 30000, {"crypto_beta": 1.0}),),
            1.5,
            0.35,
        )
        result = asyncio.run(
            analyze_private_portfolio_trade(
                repository=FakeRepository(state),
                principal=principal(),
                portfolio_id="p1",
                asset="BTC",
                signed_notional_usd=10000,
                factor_exposures={"crypto_beta": 1.0},
                market_decision={"status": "AVAILABLE", "verdict": "ENTER"},
            )
        )
        self.assertEqual(result["portfolio"]["verdict"], "VETO")
        self.assertEqual(result["combined_verdict"], "VETO")

    def test_missing_market_truth_stays_unavailable(self):
        state = PortfolioState(100000, (), 1.5, 0.35)
        result = asyncio.run(
            analyze_private_portfolio_trade(
                repository=FakeRepository(state),
                principal=principal(),
                portfolio_id="p1",
                asset="XAU",
                signed_notional_usd=10000,
            )
        )
        self.assertEqual(result["portfolio"]["verdict"], "WITHIN_LIMITS")
        self.assertEqual(result["combined_verdict"], "DECISION_UNAVAILABLE")


if __name__ == "__main__":
    unittest.main()
