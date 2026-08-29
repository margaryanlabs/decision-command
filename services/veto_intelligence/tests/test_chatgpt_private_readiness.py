import asyncio
import unittest
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace

from veto_intelligence.chatgpt_private_identity import PrivatePrincipal
from veto_intelligence.chatgpt_private_readiness import get_private_portfolio_readiness


class FakeRepository:
    def __init__(self, observed_at=None, error=None):
        self.observed_at = observed_at
        self.error = error

    async def load_latest(self, principal, *, portfolio_id):
        principal.require_scope("portfolio:read")
        if self.error:
            raise ValueError(self.error)
        return SimpleNamespace(portfolio_id=portfolio_id, source="exchange-test", observed_at=self.observed_at)


def principal(scopes=("portfolio:read",)):
    return PrivatePrincipal("user-1", "tenant-1", tuple(scopes), 1, 9999999999)


class PrivateReadinessTests(unittest.TestCase):
    def test_fresh_portfolio_is_ready_without_holdings(self):
        repo = FakeRepository(datetime.now(timezone.utc) - timedelta(seconds=10))
        result = asyncio.run(get_private_portfolio_readiness(repo, principal=principal(), portfolio_id="p1", max_age_seconds=60))
        self.assertEqual(result["status"], "READY")
        self.assertTrue(result["private_pretrade_ready"])
        self.assertNotIn("positions", result)
        self.assertNotIn("account_equity_usd", result)

    def test_stale_portfolio_is_not_ready(self):
        repo = FakeRepository(datetime.now(timezone.utc) - timedelta(minutes=10))
        result = asyncio.run(get_private_portfolio_readiness(repo, principal=principal(), portfolio_id="p1", max_age_seconds=60))
        self.assertEqual(result["status"], "PORTFOLIO_STALE")
        self.assertFalse(result["private_pretrade_ready"])

    def test_missing_scope_requires_auth(self):
        repo = FakeRepository(datetime.now(timezone.utc))
        result = asyncio.run(get_private_portfolio_readiness(repo, principal=principal(()), portfolio_id="p1", max_age_seconds=60))
        self.assertEqual(result["status"], "AUTHENTICATION_REQUIRED")
        self.assertFalse(result["portfolio_connected"])


if __name__ == "__main__":
    unittest.main()
