import unittest
from datetime import datetime, timedelta, timezone

from veto_intelligence.canary_rollback import (
    CanaryDirective,
    CanaryRuntimeState,
    evaluate_canary_runtime,
)
from veto_intelligence.paper_runner import (
    ContinuousPaperRunner,
    PaperDecisionEnvelope,
    PaperMarketTick,
)
from veto_intelligence.private_exchange_adapters import (
    BinancePrivateAdapter,
    assert_private_adapter_canary_ready,
)
from veto_intelligence.exchange_adapter import ExecutionMode
from veto_intelligence.trading_bot import BotAction, TradePlan, TradeSide


class RunnerCanaryChaosTests(unittest.TestCase):
    def plan(self):
        return TradePlan(
            action=BotAction.ENTER,
            side=TradeSide.LONG,
            entry_price=100.0,
            entry_zone_low=99.5,
            entry_zone_high=100.5,
            stop_price=95.0,
            take_profit_1=107.5,
            take_profit_2=111.25,
            take_profit_3=116.25,
            risk_budget_usd=500.0,
            notional_usd=10_000.0,
            quantity=100.0,
            leverage=1.0,
            risk_multiplier=1.0,
            reasons=(),
        )

    def test_continuous_runner_is_idempotent_across_retry(self):
        runner = ContinuousPaperRunner(starting_equity_usd=100_000.0)
        now = datetime.now(timezone.utc)
        envelope = PaperDecisionEnvelope("d1", "BTC", "TREND", self.plan(), 500.0)
        tick = PaperMarketTick(now, "BTCUSDT", 100.0, 20_000.0, 2.0)
        first = runner.submit(envelope, tick)
        second = runner.submit(envelope, tick)
        self.assertEqual(first.order_id, second.order_id)
        self.assertFalse(runner.is_stale(now=now + timedelta(seconds=10)))
        self.assertTrue(runner.is_stale(now=now + timedelta(seconds=31)))

    def test_canary_rolls_back_on_reconciliation_failure(self):
        directive = evaluate_canary_runtime(
            CanaryRuntimeState(
                starting_equity_usd=10_000.0,
                current_equity_usd=9_980.0,
                daily_pnl_usd=-20.0,
                realized_trades=5,
                consecutive_losses=0,
                unresolved_execution_incidents=0,
                reconciliation_ok=False,
                protective_orders_ok=True,
                data_quality_score=95.0,
                venue_health_score=95.0,
            )
        )
        self.assertEqual(directive.directive, CanaryDirective.ROLLBACK_TO_PAPER)
        self.assertIn("RECONCILIATION_FAILED", directive.reasons)

    def test_canary_halts_on_loss_streak(self):
        directive = evaluate_canary_runtime(
            CanaryRuntimeState(
                starting_equity_usd=10_000.0,
                current_equity_usd=9_950.0,
                daily_pnl_usd=-50.0,
                realized_trades=6,
                consecutive_losses=3,
                unresolved_execution_incidents=0,
                reconciliation_ok=True,
                protective_orders_ok=True,
                data_quality_score=95.0,
                venue_health_score=95.0,
            )
        )
        self.assertEqual(directive.directive, CanaryDirective.HALT)

    def test_private_adapter_scaffold_fails_closed(self):
        adapter = BinancePrivateAdapter()
        self.assertFalse(adapter.healthcheck())
        with self.assertRaises(RuntimeError):
            assert_private_adapter_canary_ready(adapter, mode=ExecutionMode.LIVE_CANARY)


if __name__ == "__main__":
    unittest.main()
