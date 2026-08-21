import unittest
from datetime import datetime, timedelta, timezone

from veto_intelligence.execution_control import (
    ExecutionDecision,
    ExecutionIntent,
    ExecutionMode,
    ExecutionPolicy,
    evaluate_execution_intent,
    paper_fill_price,
)


class ExecutionControlTests(unittest.TestCase):
    def setUp(self) -> None:
        self.now = datetime(2026, 8, 21, 8, 0, tzinfo=timezone.utc)
        self.intent = ExecutionIntent(
            decision_id="decision-1",
            instrument_id="BTC-USDT-PERP",
            side="BUY",
            requested_notional_usd=500.0,
            decision_state="ENTER",
            confidence=82.0,
            decision_created_at=self.now - timedelta(seconds=10),
            decision_expires_at=self.now + timedelta(minutes=5),
            execution_state="EXECUTABLE",
            fill_ratio=1.0,
            execution_cost_bps=8.0,
            portfolio_limit_breached=False,
        )

    def test_default_policy_fails_closed(self) -> None:
        result = evaluate_execution_intent(self.intent, ExecutionPolicy(), now=self.now)
        self.assertEqual(result.decision, ExecutionDecision.BLOCK)
        self.assertIn("execution mode is disabled", result.reasons)
        self.assertIn("global kill switch is engaged", result.reasons)

    def test_paper_policy_accepts_clean_intent(self) -> None:
        policy = ExecutionPolicy(mode=ExecutionMode.PAPER, kill_switch=False)
        result = evaluate_execution_intent(self.intent, policy, daily_notional_used_usd=100.0, now=self.now)
        self.assertEqual(result.decision, ExecutionDecision.ACCEPT)
        self.assertTrue(result.executable)
        self.assertEqual(result.approved_notional_usd, 500.0)

    def test_veto_and_wait_never_execute(self) -> None:
        policy = ExecutionPolicy(mode=ExecutionMode.PAPER, kill_switch=False)
        for state in ("WAIT", "REDUCE", "EXIT", "VETO", "DECISION_UNAVAILABLE"):
            intent = ExecutionIntent(**{**self.intent.__dict__, "decision_state": state}) if hasattr(self.intent, "__dict__") else ExecutionIntent(
                decision_id=self.intent.decision_id,
                instrument_id=self.intent.instrument_id,
                side=self.intent.side,
                requested_notional_usd=self.intent.requested_notional_usd,
                decision_state=state,
                confidence=self.intent.confidence,
                decision_created_at=self.intent.decision_created_at,
                decision_expires_at=self.intent.decision_expires_at,
                execution_state=self.intent.execution_state,
                fill_ratio=self.intent.fill_ratio,
                execution_cost_bps=self.intent.execution_cost_bps,
                portfolio_limit_breached=self.intent.portfolio_limit_breached,
            )
            result = evaluate_execution_intent(intent, policy, now=self.now)
            self.assertEqual(result.decision, ExecutionDecision.BLOCK)

    def test_expired_decision_is_blocked(self) -> None:
        policy = ExecutionPolicy(mode=ExecutionMode.SHADOW, kill_switch=False)
        intent = ExecutionIntent(
            decision_id=self.intent.decision_id,
            instrument_id=self.intent.instrument_id,
            side=self.intent.side,
            requested_notional_usd=self.intent.requested_notional_usd,
            decision_state=self.intent.decision_state,
            confidence=self.intent.confidence,
            decision_created_at=self.now - timedelta(minutes=10),
            decision_expires_at=self.now - timedelta(seconds=1),
            execution_state=self.intent.execution_state,
            fill_ratio=self.intent.fill_ratio,
            execution_cost_bps=self.intent.execution_cost_bps,
            portfolio_limit_breached=self.intent.portfolio_limit_breached,
        )
        result = evaluate_execution_intent(intent, policy, now=self.now)
        self.assertEqual(result.decision, ExecutionDecision.BLOCK)
        self.assertIn("decision has expired", result.reasons)

    def test_risk_and_cost_limits_block(self) -> None:
        policy = ExecutionPolicy(mode=ExecutionMode.PAPER, kill_switch=False)
        intent = ExecutionIntent(
            decision_id=self.intent.decision_id,
            instrument_id=self.intent.instrument_id,
            side=self.intent.side,
            requested_notional_usd=1_500.0,
            decision_state=self.intent.decision_state,
            confidence=60.0,
            decision_created_at=self.intent.decision_created_at,
            decision_expires_at=self.intent.decision_expires_at,
            execution_state="HIGH_IMPACT",
            fill_ratio=0.90,
            execution_cost_bps=40.0,
            portfolio_limit_breached=True,
        )
        result = evaluate_execution_intent(intent, policy, daily_notional_used_usd=4_500.0, now=self.now)
        self.assertEqual(result.decision, ExecutionDecision.BLOCK)
        self.assertGreaterEqual(len(result.reasons), 6)

    def test_paper_fill_price_is_conservative(self) -> None:
        self.assertEqual(paper_fill_price(reference_price=100.0, side="BUY", execution_cost_bps=10.0), 100.1)
        self.assertEqual(paper_fill_price(reference_price=100.0, side="SELL", execution_cost_bps=10.0), 99.9)


if __name__ == "__main__":
    unittest.main()
