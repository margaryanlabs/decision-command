"""VETO autonomous PAPER bot: entry stages fail closed, exits still reconcile.

No network, DB, credentials, order transport or live execution are involved.
"""
import unittest
from unittest.mock import AsyncMock, patch

from veto_intelligence import paper_closed_loop_runner as bot


class PaperBotEntryGateTests(unittest.IsolatedAsyncioTestCase):
    async def _cycle(self, *, mark=0, pretrade=0, autonomy=0, symbols=("BTC", "ETH")):
        with (
            patch.object(bot, "mark_bound_paper_positions", new_callable=AsyncMock) as marking,
            patch.object(bot, "produce_paper_pretrade_evidence", new_callable=AsyncMock) as pre,
            patch.object(bot, "evaluate_paper_autonomy_cycles", new_callable=AsyncMock) as agent,
            patch.object(bot, "apply_pending_paper_fills", new_callable=AsyncMock) as accounting,
            patch.object(bot, "reconcile_paper_intent_loss_streak", new_callable=AsyncMock) as risk,
        ):
            marking.side_effect = mark if isinstance(mark, BaseException) else None
            marking.return_value = None if isinstance(mark, BaseException) else mark
            pre.side_effect = pretrade if isinstance(pretrade, BaseException) else None
            pre.return_value = None if isinstance(pretrade, BaseException) else pretrade
            agent.side_effect = autonomy if isinstance(autonomy, BaseException) else None
            agent.return_value = None if isinstance(autonomy, BaseException) else autonomy
            accounting.return_value = 1
            risk.return_value = 2
            result = await bot.paper_closed_loop_tick(object(), symbols)
            return result, marking, pre, agent, accounting, risk

    async def test_successful_zero_write_pretrade_still_evaluates_autonomy(self):
        result, mark, pre, agent, accounting, risk = await self._cycle()
        self.assertIsNone(result.blocked_reason)
        self.assertEqual(result.pretrade, 0)
        self.assertEqual(result.autonomy, 0)
        self.assertFalse(result.live_execution_authority)
        mark.assert_awaited_once()
        pre.assert_awaited_once()
        agent.assert_awaited_once()
        accounting.assert_awaited_once()
        risk.assert_awaited_once()

    async def test_failed_mark_blocks_new_entries_but_reconciles_existing_paper(self):
        result, _, pre, agent, accounting, risk = await self._cycle(mark=TimeoutError())
        self.assertEqual(result.blocked_reason, "PAPER_MARK_FAILED")
        self.assertIsNone(result.pretrade)
        pre.assert_not_awaited()
        agent.assert_not_awaited()
        accounting.assert_awaited_once()
        risk.assert_awaited_once()

    async def test_failed_pretrade_blocks_bridge_without_stopping_accounting(self):
        result, _, pre, agent, accounting, risk = await self._cycle(pretrade=RuntimeError("DB unavailable"))
        self.assertEqual(result.blocked_reason, "PAPER_PRETRADE_FAILED")
        pre.assert_awaited_once()
        agent.assert_not_awaited()
        accounting.assert_awaited_once()
        risk.assert_awaited_once()

    async def test_empty_universe_does_not_invoke_strategy_or_bridge(self):
        result, _, pre, agent, accounting, risk = await self._cycle(symbols=())
        self.assertEqual(result.blocked_reason, "NO_PAPER_SYMBOLS")
        pre.assert_not_awaited()
        agent.assert_not_awaited()
        accounting.assert_awaited_once()
        risk.assert_awaited_once()

    async def test_bridge_error_is_visible_but_reconciliation_continues(self):
        result, _, pre, agent, accounting, risk = await self._cycle(autonomy=TimeoutError())
        self.assertEqual(result.blocked_reason, "PAPER_AUTONOMY_FAILED")
        pre.assert_awaited_once()
        agent.assert_awaited_once()
        accounting.assert_awaited_once()
        risk.assert_awaited_once()


if __name__ == "__main__":
    unittest.main()
