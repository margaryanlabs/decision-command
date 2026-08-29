import unittest
from datetime import datetime, timedelta, timezone

from veto_intelligence.autonomy_execution_bridge import build_autonomy_execution_envelope
from veto_intelligence.autonomy_orchestrator import AutonomyDecision
from veto_intelligence.bot_control import BotMode
from veto_intelligence.execution_agent_v2 import ExecutionAgentPlan, ExecutionTactic
from veto_intelligence.execution_control import ExecutionDecision, ExecutionMode, ExecutionPolicy
from veto_intelligence.execution_router import ExecutionPlan, ExecutionSlice


class _Order:
    def __init__(self, *, notional_usd: float = 500.0, paper_executable: bool = True):
        self.notional_usd = notional_usd
        self.paper_executable = paper_executable


class _Meta:
    pass


class AutonomyExecutionBridgeTests(unittest.TestCase):
    def setUp(self) -> None:
        self.now = datetime(2026, 8, 29, 2, 0, tzinfo=timezone.utc)
        self.execution = ExecutionPlan(
            "ROUTE",
            500.0,
            500.0,
            8.0,
            (ExecutionSlice("BINANCE", 500.0, 8.0, 0.95),),
            (),
            (),
        )
        self.policy = ExecutionPolicy(
            mode=ExecutionMode.PAPER,
            kill_switch=False,
            maximum_order_notional_usd=1000.0,
            maximum_daily_notional_usd=5000.0,
            minimum_decision_confidence=70.0,
            maximum_execution_cost_bps=15.0,
            minimum_fill_ratio=0.99,
        )

    def _decision(self, *, state: str = "READY", agent_ready: bool = True):
        agent = ExecutionAgentPlan(
            "READY" if agent_ready else "WAIT",
            ExecutionTactic.TWAP if agent_ready else None,
            500.0 if agent_ready else 0.0,
            (),
            True,
            (),
        )
        return AutonomyDecision(
            state,
            _Meta(),
            (),
            None,
            (),
            _Order(),
            agent,
            (),
        )

    def test_ready_execution_agent_can_reach_existing_paper_gate(self) -> None:
        envelope = build_autonomy_execution_envelope(
            self._decision(),
            self.execution,
            requested_mode=BotMode.EXECUTION_AGENT,
            decision_id="00000000-0000-0000-0000-000000000001",
            instrument_id="BTC-USDT-PERP",
            side="BUY",
            confidence=0.82,
            decision_created_at=self.now - timedelta(seconds=5),
            decision_expires_at=self.now + timedelta(minutes=5),
            policy=self.policy,
            now=self.now,
        )
        self.assertEqual(envelope.gate.decision, ExecutionDecision.ACCEPT)
        self.assertTrue(envelope.paper_executable)

    def test_wait_autonomy_never_upgrades_to_execution(self) -> None:
        envelope = build_autonomy_execution_envelope(
            self._decision(state="WAIT"),
            self.execution,
            requested_mode=BotMode.EXECUTION_AGENT,
            decision_id="00000000-0000-0000-0000-000000000002",
            instrument_id="BTC-USDT-PERP",
            side="BUY",
            confidence=0.90,
            decision_created_at=self.now - timedelta(seconds=5),
            decision_expires_at=self.now + timedelta(minutes=5),
            policy=self.policy,
            now=self.now,
        )
        self.assertEqual(envelope.gate.decision, ExecutionDecision.BLOCK)
        self.assertFalse(envelope.paper_executable)

    def test_execution_agent_requires_agent_ready(self) -> None:
        envelope = build_autonomy_execution_envelope(
            self._decision(agent_ready=False),
            self.execution,
            requested_mode=BotMode.EXECUTION_AGENT,
            decision_id="00000000-0000-0000-0000-000000000003",
            instrument_id="BTC-USDT-PERP",
            side="SELL",
            confidence=82.0,
            decision_created_at=self.now - timedelta(seconds=5),
            decision_expires_at=self.now + timedelta(minutes=5),
            policy=self.policy,
            now=self.now,
        )
        self.assertEqual(envelope.gate.decision, ExecutionDecision.BLOCK)

    def test_guarded_live_is_physically_downgraded_to_wait(self) -> None:
        envelope = build_autonomy_execution_envelope(
            self._decision(),
            self.execution,
            requested_mode=BotMode.GUARDED_LIVE,
            decision_id="00000000-0000-0000-0000-000000000004",
            instrument_id="BTC-USDT-PERP",
            side="BUY",
            confidence=90.0,
            decision_created_at=self.now - timedelta(seconds=5),
            decision_expires_at=self.now + timedelta(minutes=5),
            policy=self.policy,
            now=self.now,
        )
        self.assertEqual(envelope.gate.decision, ExecutionDecision.BLOCK)
        self.assertFalse(envelope.paper_executable)


if __name__ == "__main__":
    unittest.main()
