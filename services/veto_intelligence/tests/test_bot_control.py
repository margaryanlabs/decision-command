import unittest

from veto_intelligence.bot_control import (
    BotMode,
    BotPolicy,
    BotReadiness,
    BotState,
    evaluate_bot_mode,
    execution_policy_for_bot,
)
from veto_intelligence.execution_control import ExecutionMode


class BotControlTests(unittest.TestCase):
    def clean(self, **overrides):
        values = dict(
            market_observed=True,
            market_fresh=True,
            safety_trusted=True,
            safety_clean=True,
            admission_trusted=True,
            admission_action="ENTER_LONG",
            account_observed=True,
            model_eligible=True,
            route_healthy=True,
            reconciliation_healthy=True,
            adapter_trading_enabled=False,
            live_transport_available=False,
            live_armed=False,
        )
        values.update(overrides)
        return BotReadiness(**values)

    def test_signal_mode_never_gets_execution_authority(self):
        result = evaluate_bot_mode(self.clean(), BotPolicy(mode=BotMode.SIGNAL_ONLY))
        self.assertEqual(result.signal, "LONG")
        self.assertTrue(result.can_emit_signal)
        self.assertFalse(result.can_paper_execute)
        self.assertFalse(result.can_live_execute)
        self.assertEqual(result.execution_mode, ExecutionMode.DISABLED)

    def test_algorithmic_paper_executes_only_after_clean_gates(self):
        policy = BotPolicy(mode=BotMode.ALGORITHMIC_PAPER, kill_switch=False)
        result = evaluate_bot_mode(self.clean(), policy)
        self.assertEqual(result.effective_state, BotState.READY)
        self.assertTrue(result.can_paper_execute)
        self.assertFalse(result.can_live_execute)
        self.assertEqual(execution_policy_for_bot(policy, result).mode, ExecutionMode.PAPER)

    def test_execution_agent_uses_paper_authority_when_ready(self):
        policy = BotPolicy(mode=BotMode.EXECUTION_AGENT, kill_switch=False)
        result = evaluate_bot_mode(self.clean(admission_action="ENTER_SHORT"), policy)
        self.assertEqual(result.signal, "SHORT")
        self.assertTrue(result.uses_adaptive_execution)
        self.assertTrue(result.can_paper_execute)
        self.assertFalse(result.has_money_authority)

    def test_execution_agent_falls_to_shadow_when_evidence_is_missing(self):
        policy = BotPolicy(mode=BotMode.EXECUTION_AGENT, kill_switch=False)
        result = evaluate_bot_mode(self.clean(route_healthy=False), policy)
        self.assertEqual(result.effective_state, BotState.WAIT)
        self.assertFalse(result.can_paper_execute)
        self.assertEqual(result.execution_mode, ExecutionMode.SHADOW)
        self.assertEqual(execution_policy_for_bot(policy, result).mode, ExecutionMode.SHADOW)

    def test_guarded_live_is_physically_locked_without_trading_transport(self):
        policy = BotPolicy(mode=BotMode.GUARDED_LIVE, kill_switch=False, live_execution_enabled=True)
        result = evaluate_bot_mode(self.clean(live_armed=True), policy)
        self.assertEqual(result.effective_state, BotState.LOCKED)
        self.assertFalse(result.can_live_execute)
        self.assertIn("no exchange adapter has trading authority", result.reasons)
        self.assertIn("live order transport is not installed", result.reasons)

    def test_guarded_live_requires_explicit_server_enable_and_arm(self):
        policy = BotPolicy(mode=BotMode.GUARDED_LIVE, kill_switch=False)
        result = evaluate_bot_mode(
            self.clean(adapter_trading_enabled=True, live_transport_available=True),
            policy,
        )
        self.assertEqual(result.effective_state, BotState.LOCKED)
        self.assertIn("live execution is disabled by server policy", result.reasons)
        self.assertIn("operator live session is not armed", result.reasons)

    def test_kill_switch_overrides_paper_modes(self):
        policy = BotPolicy(mode=BotMode.ALGORITHMIC_PAPER, kill_switch=True)
        result = evaluate_bot_mode(self.clean(), policy)
        self.assertEqual(result.effective_state, BotState.WAIT)
        self.assertFalse(result.can_paper_execute)
        self.assertIn("global bot kill switch is engaged", result.reasons)

    def test_veto_or_wait_admission_never_executes(self):
        policy = BotPolicy(mode=BotMode.ALGORITHMIC_PAPER, kill_switch=False)
        for action in ("WAIT", "VETO", None):
            result = evaluate_bot_mode(self.clean(admission_action=action), policy)
            self.assertFalse(result.can_paper_execute)
            self.assertFalse(result.can_live_execute)


if __name__ == "__main__":
    unittest.main()
