import unittest

from veto_intelligence.capital_governor import (
    CapitalGovernorState,
    CapitalMode,
    evaluate_capital_governor,
)
from veto_intelligence.paper_broker import PaperBroker, PaperOrderState
from veto_intelligence.position_manager import (
    ManagedPosition,
    PositionContext,
    PositionDirective,
    manage_position,
)
from veto_intelligence.trading_bot import (
    BotAccountState,
    BotAction,
    BotDecisionInput,
    BotMarketState,
    TradeSide,
    build_trade_plan,
)
from veto_intelligence.trading_orchestrator import build_governed_trade_plan


class TradingBotCoreTests(unittest.TestCase):
    def market(self, **overrides):
        values = dict(
            price=100_000.0,
            atr=2_000.0,
            volatility_pct=0.025,
            data_quality_score=92.0,
            venue_health_score=90.0,
            execution_cost_bps=7.0,
            fill_ratio=1.0,
            event_wait_required=False,
            regime_alignment=0.8,
        )
        values.update(overrides)
        return BotMarketState(**values)

    def account(self, **overrides):
        values = dict(
            equity_usd=100_000.0,
            daily_pnl_usd=500.0,
            peak_equity_usd=102_000.0,
            gross_notional_usd=20_000.0,
        )
        values.update(overrides)
        return BotAccountState(**values)

    def decision(self, **overrides):
        values = dict(
            decision=BotAction.ENTER,
            side=TradeSide.LONG,
            confidence=0.78,
        )
        values.update(overrides)
        return BotDecisionInput(**values)

    def test_sizes_trade_from_stop_risk_and_caps_notional(self):
        plan = build_trade_plan(self.decision(), self.market(), self.account())
        self.assertEqual(plan.action, BotAction.ENTER)
        self.assertGreater(plan.risk_budget_usd, 0)
        self.assertGreater(plan.notional_usd, 0)
        self.assertLessEqual(plan.notional_usd, 35_000.0)
        self.assertGreater(plan.take_profit_1, plan.entry_price)
        self.assertLess(plan.stop_price, plan.entry_price)

    def test_daily_loss_kill_switch_vetoes_new_entry(self):
        plan = build_trade_plan(
            self.decision(),
            self.market(),
            self.account(daily_pnl_usd=-3_000.0),
        )
        self.assertEqual(plan.action, BotAction.VETO)
        self.assertIn("DAILY_LOSS_KILL_SWITCH", plan.reasons)

    def test_bad_data_vetoes(self):
        plan = build_trade_plan(
            self.decision(),
            self.market(data_quality_score=40.0),
            self.account(),
        )
        self.assertEqual(plan.action, BotAction.VETO)
        self.assertIn("DATA_QUALITY_BELOW_POLICY", plan.reasons)

    def test_position_manager_moves_stop_to_break_even_after_one_r(self):
        position = ManagedPosition(
            side=TradeSide.LONG,
            entry_price=100.0,
            current_price=110.0,
            stop_price=90.0,
            take_profit_1=115.0,
            take_profit_2=122.5,
            quantity=2.0,
            minutes_open=30,
        )
        instruction = manage_position(
            position,
            PositionContext(
                decision=BotAction.ENTER,
                thesis_invalidated=False,
                data_quality_score=95.0,
                venue_health_score=95.0,
                regime_alignment=0.8,
                event_wait_required=False,
                trailing_atr=4.0,
            ),
        )
        self.assertEqual(instruction.directive, PositionDirective.MOVE_STOP)
        self.assertEqual(instruction.new_stop_price, 100.0)

    def test_paper_broker_is_idempotent(self):
        plan = build_trade_plan(self.decision(), self.market(), self.account())
        broker = PaperBroker()
        first = broker.submit_market(
            plan,
            client_order_id="decision-123-entry-1",
            market_price=100_000.0,
            available_notional_usd=50_000.0,
        )
        second = broker.submit_market(
            plan,
            client_order_id="decision-123-entry-1",
            market_price=101_000.0,
            available_notional_usd=50_000.0,
        )
        self.assertEqual(first.order_id, second.order_id)
        self.assertEqual(first.state, PaperOrderState.FILLED)
        self.assertEqual(first.fill.price, second.fill.price)

    def test_capital_governor_halts_after_loss_streak(self):
        directive = evaluate_capital_governor(
            CapitalGovernorState(
                equity_usd=100_000.0,
                peak_equity_usd=103_000.0,
                daily_pnl_usd=-500.0,
                open_risk_usd=500.0,
                consecutive_losses=5,
                system_quality_score=95.0,
            )
        )
        self.assertEqual(directive.mode, CapitalMode.HALTED)
        self.assertFalse(directive.allow_new_entries)
        self.assertIn("LOSS_STREAK_HALT", directive.reason_codes)

    def test_governor_reduces_position_size_before_halt(self):
        directive = evaluate_capital_governor(
            CapitalGovernorState(
                equity_usd=100_000.0,
                peak_equity_usd=101_000.0,
                daily_pnl_usd=-1_600.0,
                open_risk_usd=500.0,
                consecutive_losses=3,
                system_quality_score=95.0,
            )
        )
        raw = build_trade_plan(self.decision(), self.market(), self.account())
        governed = build_governed_trade_plan(
            self.decision(), self.market(), self.account(), directive
        )
        self.assertEqual(directive.mode, CapitalMode.REDUCED)
        self.assertLess(governed.notional_usd, raw.notional_usd)
        self.assertGreater(governed.notional_usd, 0)


if __name__ == "__main__":
    unittest.main()
