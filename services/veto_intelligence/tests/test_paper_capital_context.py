import unittest
from datetime import datetime, timezone

from veto_intelligence.paper_capital_context import (
    PAPER_PORTFOLIO_AUTHORITY_VIOLATION,
    PAPER_PORTFOLIO_BINDING_DISABLED,
    PAPER_PORTFOLIO_REQUIRED,
    load_bound_paper_capital_context,
    paper_authority_is_valid,
)


class _FakeConn:
    def __init__(self, binding=None, positions=()):
        self.binding = binding
        self.positions = list(positions)
        self.position_reads = 0

    async def fetchrow(self, query, *args):
        return self.binding

    async def fetch(self, query, *args):
        self.position_reads += 1
        return self.positions


def _binding(**overrides):
    row = {
        "paper_portfolio_id": "00000000-0000-0000-0000-000000000201",
        "owner_user_id": "00000000-0000-0000-0000-000000000301",
        "portfolio_owner_user_id": "00000000-0000-0000-0000-000000000301",
        "enabled": True,
        "status": "ACTIVE",
        "source_class": "PAPER_SIMULATED",
        "capital_authority": "PAPER_ONLY",
        "observed_equity_eligible": False,
        "grants_execution_authority": False,
        "eligible_for_proof_edge": False,
        "binding_observed_equity_eligible": False,
        "binding_grants_execution_authority": False,
        "binding_grants_live_execution_authority": False,
        "binding_eligible_for_proof_edge": False,
        "cash_usd": 10_000.0,
        "realized_pnl_usd": 0.0,
        "fees_usd": 0.0,
        "funding_usd": 0.0,
        "updated_at": datetime(2026, 9, 11, 0, 0, tzinfo=timezone.utc),
    }
    row.update(overrides)
    return row


class PaperAuthorityPureTests(unittest.TestCase):
    def test_valid_paper_contract_has_no_live_or_observed_authority(self):
        self.assertTrue(paper_authority_is_valid(_binding()))

    def test_any_live_authority_bit_fails_closed(self):
        self.assertFalse(
            paper_authority_is_valid(_binding(binding_grants_live_execution_authority=True))
        )

    def test_observed_equity_eligibility_fails_closed(self):
        self.assertFalse(paper_authority_is_valid(_binding(observed_equity_eligible=True)))


class PaperCapitalContextAsyncTests(unittest.IsolatedAsyncioTestCase):
    async def test_missing_binding_is_explicit_data_gap(self):
        conn = _FakeConn(binding=None)
        context, gap = await load_bound_paper_capital_context(conn)
        self.assertIsNone(context)
        self.assertEqual(gap, PAPER_PORTFOLIO_REQUIRED)
        self.assertEqual(conn.position_reads, 0)

    async def test_disabled_binding_does_not_read_or_infer_any_portfolio(self):
        conn = _FakeConn(binding=_binding(enabled=False))
        context, gap = await load_bound_paper_capital_context(conn)
        self.assertIsNone(context)
        self.assertEqual(gap, PAPER_PORTFOLIO_BINDING_DISABLED)
        self.assertEqual(conn.position_reads, 0)

    async def test_owner_mismatch_fails_closed_before_position_read(self):
        conn = _FakeConn(
            binding=_binding(portfolio_owner_user_id="00000000-0000-0000-0000-000000000999")
        )
        context, gap = await load_bound_paper_capital_context(conn)
        self.assertIsNone(context)
        self.assertEqual(gap, PAPER_PORTFOLIO_AUTHORITY_VIOLATION)
        self.assertEqual(conn.position_reads, 0)

    async def test_valid_binding_builds_paper_only_signed_exposure(self):
        conn = _FakeConn(
            binding=_binding(cash_usd=10_000.0),
            positions=(
                {
                    "symbol": "BTC-USDT-PERP",
                    "side": "LONG",
                    "notional_usd": 2_000.0,
                    "unrealized_pnl_usd": 125.0,
                    "updated_at": datetime(2026, 9, 11, 0, 1, tzinfo=timezone.utc),
                },
                {
                    "symbol": "ETH-USDT-PERP",
                    "side": "SHORT",
                    "notional_usd": 500.0,
                    "unrealized_pnl_usd": -25.0,
                    "updated_at": datetime(2026, 9, 11, 0, 1, tzinfo=timezone.utc),
                },
            ),
        )
        context, gap = await load_bound_paper_capital_context(conn)
        self.assertIsNone(gap)
        self.assertIsNotNone(context)
        assert context is not None
        self.assertEqual(context.equity_usd, 10_100.0)
        self.assertFalse(context.observed_equity_eligible)
        self.assertFalse(context.grants_execution_authority)
        self.assertFalse(context.grants_live_execution_authority)
        exposures = {row.asset: row.signed_notional_usd for row in context.positions}
        self.assertEqual(exposures["BTC"], 2_000.0)
        self.assertEqual(exposures["ETH"], -500.0)


if __name__ == "__main__":
    unittest.main()
