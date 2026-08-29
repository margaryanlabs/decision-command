import unittest

from veto_intelligence.backend_runtime_preflight import (
    BackendRuntimeEvidence,
    RuntimePreflightState,
    evaluate_backend_runtime_preflight,
)
from veto_intelligence.bot_control import BotMode
from veto_intelligence.capital_governor import CapitalMode
from veto_intelligence.portfolio_circuit_breaker import PortfolioCircuitAction


class BackendRuntimePreflightTests(unittest.TestCase):
    def healthy(self, **overrides): -> BackendRuntimeEvidence:
        values = dict(
            release_identity_present=True,
            database_reachable=True,
            worker_fresh=True,
            market_safety_clean=True,
            trade_admission_fresh=True,
            bot_control_observed=True,
            futures_policy_observed=True,
            capital_authority="OBSERVED",
            capital_governor_mode=CapitalMode.NORMAL,
            portfolio_circuit_action=PortfolioCircuitAction.ALLOW,
            reconciliation_healthy=True,
            unresolved_reconciliation_findings=0,
            unknown_order_count=0,
            external_order_count=0,
            paper_fill_count=50,
            protected_paper_fill_count=50,
            observed_outcome_count=50,
            recovery_drills_ready=True,
            paper_capital_runtime_supported=False,
            bot_kill_switch_active=False,
            promotion_eligible=True,
            live_execution_policy_enabled=True,
            live_transport_available=True,
            adapter_trading_enabled=True,
            live_session_armed=True,
            two_person_approval_present=True,
        )
        values.update(overrides)
        return BackendRuntimeEvidence(**values)

    def test_signal_mode_does_not_require_capital(self):
        result = evaluate_backend_runtime_preflight(
            requested_mode=BotMode.SIGNAL_ONLY,
            evidence=self.healthy(capital_authority="NONE", bot_kill_switch_active=True),
        )
        self.assertTrue(result.eligible)
        self.assertEqual(result.state, RuntimePreflightState.READY)
        self.assertFalse(result.grants_execution_authority)

    def test_paper_mode_accepts_observed_capital_when_all_gates_are_healthy(self):
        result = evaluate_backend_runtime_preflight(
            requested_mode=BotMode.ALGORITHMIC_PAPER,
            evidence=self.healthy(),
        )
        self.assertTrue(result.eligible)
        self.assertEqual(result.state, RuntimePreflightState.READY)
        self.assertFalse(result.grants_execution_authority)

    def test_server_paper_capital_requires_explicit_runtime_support(self):
        result = evaluate_backend_runtime_preflight(
            requested_mode=BotMode.ALGORITHMIC_PAPER,
            evidence=self.healthy(capital_authority="PAPER_SERVER", paper_capital_runtime_supported=False),
        )
        self.assertFalse(result.eligible)
        self.assertIn("PAPER_CAPITAL_RUNTIME_NOT_ENABLED", result.blockers)

        enabled = evaluate_backend_runtime_preflight(
            requested_mode=BotMode.ALGORITHMIC_PAPER,
            evidence=self.healthy(capital_authority="PAPER_SERVER", paper_capital_runtime_supported=True),
        )
        self.assertTrue(enabled.eligible)

    def test_local_paper_capital_never_satisfies_server_runtime(self):
        result = evaluate_backend_runtime_preflight(
            requested_mode=BotMode.ALGORITHMIC_PAPER,
            evidence=self.healthy(capital_authority="PAPER_LOCAL"),
        )
        self.assertFalse(result.eligible)
        self.assertIn("LOCAL_PAPER_CAPITAL_NOT_SERVER_AUTHORITATIVE", result.blockers)

    def test_throttled_governor_is_ready_reduced_not_upgraded(self):
        result = evaluate_backend_runtime_preflight(
            requested_mode=BotMode.ALGORITHMIC_PAPER,
            evidence=self.healthy(capital_governor_mode=CapitalMode.THROTTLED),
        )
        self.assertTrue(result.eligible)
        self.assertEqual(result.state, RuntimePreflightState.READY_REDUCED)
        self.assertIn("CAPITAL_GOVERNOR_THROTTLED", result.warnings)

    def test_halted_governor_blocks_execution(self):
        result = evaluate_backend_runtime_preflight(
            requested_mode=BotMode.ALGORITHMIC_PAPER,
            evidence=self.healthy(capital_governor_mode=CapitalMode.HALTED),
        )
        self.assertFalse(result.eligible)
        self.assertIn("CAPITAL_GOVERNOR_HALTED", result.blockers)

    def test_portfolio_circuit_blocks_new_risk(self):
        result = evaluate_backend_runtime_preflight(
            requested_mode=BotMode.ALGORITHMIC_PAPER,
            evidence=self.healthy(portfolio_circuit_action=PortfolioCircuitAction.HALT_NEW_RISK),
        )
        self.assertFalse(result.eligible)
        self.assertIn("PORTFOLIO_CIRCUIT:HALT_NEW_RISK", result.blockers)

    def test_execution_agent_requires_recovery_and_full_protection(self):
        result = evaluate_backend_runtime_preflight(
            requested_mode=BotMode.EXECUTION_AGENT,
            evidence=self.healthy(
                recovery_drills_ready=False,
                paper_fill_count=20,
                protected_paper_fill_count=19,
            ),
        )
        self.assertFalse(result.eligible)
        self.assertIn("RECOVERY_DRILLS_NOT_READY", result.blockers)
        self.assertIn("PAPER_PROTECTIVE_COVERAGE_INCOMPLETE", result.blockers)

    def test_unknown_or_external_orders_block_execution(self):
        result = evaluate_backend_runtime_preflight(
            requested_mode=BotMode.EXECUTION_AGENT,
            evidence=self.healthy(unknown_order_count=1, external_order_count=1),
        )
        self.assertFalse(result.eligible)
        self.assertIn("UNKNOWN_ORDERS_PRESENT", result.blockers)
        self.assertIn("UNOWNED_EXTERNAL_ORDERS_PRESENT", result.blockers)

    def test_guarded_live_requires_every_explicit_live_gate(self):
        result = evaluate_backend_runtime_preflight(
            requested_mode=BotMode.GUARDED_LIVE,
            evidence=self.healthy(
                promotion_eligible=False,
                live_execution_policy_enabled=False,
                live_transport_available=False,
                adapter_trading_enabled=False,
                live_session_armed=False,
                two_person_approval_present=False,
            ),
        )
        self.assertFalse(result.eligible)
        expected = {
            "GUARDED_LIVE_PROMOTION_NOT_ELIGIBLE",
            "LIVE_EXECUTION_POLICY_DISABLED",
            "LIVE_TRANSPORT_UNAVAILABLE",
            "TRADING_ADAPTER_NOT_ENABLED",
            "LIVE_SESSION_NOT_ARMED",
            "TWO_PERSON_APPROVAL_REQUIRED",
        }
        self.assertTrue(expected.issubset(set(result.blockers)))

    def test_even_green_guarded_live_preflight_never_grants_execution_authority(self):
        result = evaluate_backend_runtime_preflight(
            requested_mode=BotMode.GUARDED_LIVE,
            evidence=self.healthy(),
        )
        self.assertTrue(result.eligible)
        self.assertFalse(result.grants_execution_authority)

    def test_invalid_counts_and_protection_ratio_are_rejected(self):
        with self.assertRaises(ValueError):
            self.healthy(unknown_order_count=-1)
        with self.assertRaises(ValueError):
            self.healthy(paper_fill_count=2, protected_paper_fill_count=3)


if __name__ == "__main__":
    unittest.main()
