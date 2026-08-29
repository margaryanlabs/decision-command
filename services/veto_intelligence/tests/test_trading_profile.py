import os
import unittest
from datetime import datetime, timedelta, timezone
from unittest.mock import patch

from veto_intelligence.autonomy_paper_runner import _control_identity
from veto_intelligence.execution_control import (
    ExecutionDecision,
    ExecutionIntent,
    ExecutionMode,
    ExecutionPolicy,
    evaluate_execution_intent,
    load_execution_policy,
)
from veto_intelligence.bot_control import load_bot_policy
from veto_intelligence.trading_profile import TradingRiskProfile


class TradingProfileTests(unittest.TestCase):
    def valid_intent(self, *, portfolio_limit_breached: bool = False) -> ExecutionIntent:
        now = datetime.now(timezone.utc)
        return ExecutionIntent(
            decision_id="cycle",
            instrument_id="BTCUSDT",
            side="BUY",
            requested_notional_usd=1_500.0,
            decision_state="ENTER",
            confidence=69.0,
            decision_created_at=now - timedelta(seconds=2),
            decision_expires_at=now + timedelta(seconds=30),
            execution_state="EXECUTABLE",
            fill_ratio=0.98,
            execution_cost_bps=18.0,
            portfolio_limit_breached=portfolio_limit_breached,
        )

    def test_standard_profile_preserves_existing_defaults(self) -> None:
        with patch.dict(os.environ, {}, clear=True):
            bot = load_bot_policy()
            execution = load_execution_policy()
        self.assertEqual(bot.risk_profile, TradingRiskProfile.STANDARD)
        self.assertEqual(execution.risk_profile, TradingRiskProfile.STANDARD)
        self.assertEqual(bot.maximum_order_notional_usd, 1_000.0)
        self.assertEqual(bot.maximum_daily_notional_usd, 5_000.0)
        self.assertEqual(bot.minimum_decision_confidence, 70.0)
        self.assertEqual(bot.maximum_execution_cost_bps, 15.0)
        self.assertEqual(bot.minimum_fill_ratio, 0.99)

    def test_aggressive_profile_is_bounded_and_shared_by_both_gates(self) -> None:
        env = {
            "VETO_TRADING_PROFILE": "AGGRESSIVE",
            "VETO_BOT_KILL_SWITCH": "false",
            "VETO_EXECUTION_KILL_SWITCH": "false",
            "VETO_EXECUTION_MODE": "PAPER",
        }
        with patch.dict(os.environ, env, clear=True):
            bot = load_bot_policy()
            execution = load_execution_policy()
        self.assertEqual(bot.risk_profile, TradingRiskProfile.AGGRESSIVE)
        self.assertEqual(execution.risk_profile, TradingRiskProfile.AGGRESSIVE)
        self.assertEqual(bot.maximum_order_notional_usd, 2_000.0)
        self.assertEqual(bot.maximum_daily_notional_usd, 15_000.0)
        self.assertEqual(bot.minimum_decision_confidence, 68.0)
        self.assertEqual(bot.maximum_execution_cost_bps, 20.0)
        self.assertEqual(bot.minimum_fill_ratio, 0.97)
        self.assertEqual(
            (
                bot.maximum_order_notional_usd,
                bot.maximum_daily_notional_usd,
                bot.minimum_decision_confidence,
                bot.maximum_execution_cost_bps,
                bot.minimum_fill_ratio,
            ),
            (
                execution.maximum_order_notional_usd,
                execution.maximum_daily_notional_usd,
                execution.minimum_decision_confidence,
                execution.maximum_execution_cost_bps,
                execution.minimum_fill_ratio,
            ),
        )

    def test_same_trade_blocked_standard_but_allowed_aggressive(self) -> None:
        intent = self.valid_intent()
        standard = ExecutionPolicy(
            mode=ExecutionMode.PAPER,
            kill_switch=False,
            risk_profile=TradingRiskProfile.STANDARD,
        )
        aggressive = ExecutionPolicy(
            mode=ExecutionMode.PAPER,
            kill_switch=False,
            maximum_order_notional_usd=2_000.0,
            maximum_daily_notional_usd=15_000.0,
            minimum_decision_confidence=68.0,
            maximum_execution_cost_bps=20.0,
            minimum_fill_ratio=0.97,
            risk_profile=TradingRiskProfile.AGGRESSIVE,
        )
        self.assertEqual(evaluate_execution_intent(intent, standard).decision, ExecutionDecision.BLOCK)
        self.assertEqual(evaluate_execution_intent(intent, aggressive).decision, ExecutionDecision.ACCEPT)

    def test_aggressive_profile_never_bypasses_portfolio_veto(self) -> None:
        aggressive = ExecutionPolicy(
            mode=ExecutionMode.PAPER,
            kill_switch=False,
            maximum_order_notional_usd=2_000.0,
            maximum_daily_notional_usd=15_000.0,
            minimum_decision_confidence=68.0,
            maximum_execution_cost_bps=20.0,
            minimum_fill_ratio=0.97,
            risk_profile=TradingRiskProfile.AGGRESSIVE,
        )
        result = evaluate_execution_intent(self.valid_intent(portfolio_limit_breached=True), aggressive)
        self.assertEqual(result.decision, ExecutionDecision.BLOCK)
        self.assertIn("portfolio risk limit is breached", result.reasons)

    def test_aggressive_profile_never_bypasses_kill_switch(self) -> None:
        aggressive = ExecutionPolicy(
            mode=ExecutionMode.PAPER,
            kill_switch=True,
            maximum_order_notional_usd=2_000.0,
            maximum_daily_notional_usd=15_000.0,
            minimum_decision_confidence=68.0,
            maximum_execution_cost_bps=20.0,
            minimum_fill_ratio=0.97,
            risk_profile=TradingRiskProfile.AGGRESSIVE,
        )
        result = evaluate_execution_intent(self.valid_intent(), aggressive)
        self.assertEqual(result.decision, ExecutionDecision.BLOCK)
        self.assertIn("global kill switch is engaged", result.reasons)

    def test_explicit_numeric_env_override_wins_over_profile_default(self) -> None:
        env = {
            "VETO_TRADING_PROFILE": "AGGRESSIVE",
            "VETO_MAX_ORDER_NOTIONAL_USD": "1250",
            "VETO_MIN_EXECUTION_CONFIDENCE": "74",
        }
        with patch.dict(os.environ, env, clear=True):
            policy = load_bot_policy()
        self.assertEqual(policy.risk_profile, TradingRiskProfile.AGGRESSIVE)
        self.assertEqual(policy.maximum_order_notional_usd, 1_250.0)
        self.assertEqual(policy.minimum_decision_confidence, 74.0)

    def test_profile_change_changes_immutable_control_identity(self) -> None:
        updated_at = datetime(2026, 8, 29, 4, 0, tzinfo=timezone.utc)
        standard = ExecutionPolicy(risk_profile=TradingRiskProfile.STANDARD)
        aggressive = ExecutionPolicy(risk_profile=TradingRiskProfile.AGGRESSIVE)
        standard_id = _control_identity(
            execution_policy=standard,
            bot_control_version="bot-control-v2",
            bot_control_updated_at=updated_at,
            bot_mode="ALGORITHMIC_PAPER",
        )
        aggressive_id = _control_identity(
            execution_policy=aggressive,
            bot_control_version="bot-control-v2",
            bot_control_updated_at=updated_at,
            bot_mode="ALGORITHMIC_PAPER",
        )
        self.assertNotEqual(standard_id, aggressive_id)
        self.assertIn(":STANDARD:", standard_id)
        self.assertIn(":AGGRESSIVE:", aggressive_id)

    def test_invalid_profile_fails_closed_at_configuration(self) -> None:
        with patch.dict(os.environ, {"VETO_TRADING_PROFILE": "YOLO"}, clear=True):
            with self.assertRaises(RuntimeError):
                load_bot_policy()


if __name__ == "__main__":
    unittest.main()
