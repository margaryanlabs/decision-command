import asyncio
import unittest
from unittest.mock import AsyncMock, patch

from veto_intelligence.chatgpt_private_identity import PrivatePrincipal
from veto_intelligence.chatgpt_trade_router import analyze_trade_proposal_routed


def principal():
    return PrivatePrincipal("user-1", "tenant-1", ("portfolio:read",), 1, 9999999999)


class TradeRouterTests(unittest.TestCase):
    def test_no_principal_routes_public(self):
        with patch("veto_intelligence.chatgpt_trade_router.analyze_trade_proposal", new=AsyncMock(return_value={"status": "PUBLIC"})):
            result = asyncio.run(analyze_trade_proposal_routed(symbol="BTC", direction="LONG", entry=100, stop=90, target=120, position_size=1))
        self.assertEqual(result["routing"]["mode"], "PUBLIC")

    def test_ready_private_routes_private(self):
        with patch("veto_intelligence.chatgpt_trade_router.get_private_portfolio_readiness", new=AsyncMock(return_value={"status": "READY", "private_pretrade_ready": True})), patch("veto_intelligence.chatgpt_trade_router.analyze_authenticated_canonical_pretrade", new=AsyncMock(return_value={"status": "PRIVATE"})):
            result = asyncio.run(analyze_trade_proposal_routed(
                symbol="BTC", direction="LONG", entry=100, stop=90, target=120, position_size=1,
                private_pool=object(), principal=principal(), portfolio_id="p1", proposed_signed_notional_usd=10000,
            ))
        self.assertEqual(result["status"], "PRIVATE")
        self.assertEqual(result["routing"]["mode"], "AUTHENTICATED_PRIVATE")

    def test_unready_private_falls_back_public(self):
        with patch("veto_intelligence.chatgpt_trade_router.get_private_portfolio_readiness", new=AsyncMock(return_value={"status": "PORTFOLIO_STALE", "private_pretrade_ready": False})), patch("veto_intelligence.chatgpt_trade_router.analyze_trade_proposal", new=AsyncMock(return_value={"status": "PUBLIC"})):
            result = asyncio.run(analyze_trade_proposal_routed(
                symbol="BTC", direction="LONG", entry=100, stop=90, target=120, position_size=1,
                private_pool=object(), principal=principal(), portfolio_id="p1", proposed_signed_notional_usd=10000,
            ))
        self.assertEqual(result["status"], "PUBLIC")
        self.assertEqual(result["routing"]["mode"], "PUBLIC_FALLBACK")
        self.assertEqual(result["routing"]["reason"], "PORTFOLIO_STALE")


if __name__ == "__main__":
    unittest.main()
