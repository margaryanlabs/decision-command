import unittest

from veto_intelligence.bot_control import BotMode
from veto_intelligence.promotion_authority import (
    PromotionEvidence,
    PromotionPolicy,
    evaluate_promotion,
)


class PromotionAuthorityTests(unittest.TestCase):
    def healthy(self, *, fills: int = 120, outcomes: int = 120) -> PromotionEvidence:
        return PromotionEvidence(
            release_ready=True,
            database_ready=True,
            worker_healthy=True,
            market_safety_clean=True,
            capital_observed=True,
            reconciliation_healthy=True,
            paper_fill_count=fills,
            protected_paper_fill_count=fills,
            observed_outcome_count=outcomes,
            unresolved_reconciliation_findings=0,
            open_runtime_incidents=0,
            recovery_drills_ready=True,
            live_transport_available=True,
            adapter_trading_enabled=True,
            live_session_armed=True,
            live_execution_policy_enabled=True,
        )

    def test_signal_to_paper_can_be_eligible_without_granting_authority(self):
        decision = evaluate_promotion(
            from_mode=BotMode.SIGNAL_ONLY,
            requested_mode=BotMode.ALGORITHMIC_PAPER,
            evidence=self.healthy(fills=0, outcomes=0),
        )
        self.assertTrue(decision.allowed)
        self.assertFalse(decision.grants_execution_authority)

    def test_stage_skip_is_rejected(self):
        decision = evaluate_promotion(
            from_mode=BotMode.SIGNAL_ONLY,
            requested_mode=BotMode.EXECUTION_AGENT,
            evidence=self.healthy(),
            approver_actor_ids=("operator-a",),
        )
        self.assertFalse(decision.allowed)
        self.assertIn("PROMOTION_MUST_ADVANCE_EXACTLY_ONE_STAGE", decision.blockers)

    def test_execution_agent_requires_complete_protective_coverage(self):
        evidence = self.healthy(fills=25, outcomes=25)
        evidence = PromotionEvidence(
            **{
                **evidence.__dict__,
                "protected_paper_fill_count": 24,
            }
        )
        decision = evaluate_promotion(
            from_mode=BotMode.ALGORITHMIC_PAPER,
            requested_mode=BotMode.EXECUTION_AGENT,
            evidence=evidence,
            approver_actor_ids=("operator-a",),
        )
        self.assertFalse(decision.allowed)
        self.assertIn("PAPER_PROTECTIVE_COVERAGE_INCOMPLETE", decision.blockers)

    def test_execution_agent_requires_operator_approval(self):
        decision = evaluate_promotion(
            from_mode=BotMode.ALGORITHMIC_PAPER,
            requested_mode=BotMode.EXECUTION_AGENT,
            evidence=self.healthy(fills=25, outcomes=25),
        )
        self.assertFalse(decision.allowed)
        self.assertIn("OPERATOR_APPROVAL_REQUIRED", decision.blockers)

    def test_guarded_live_is_disabled_by_default_even_if_everything_else_is_green(self):
        decision = evaluate_promotion(
            from_mode=BotMode.EXECUTION_AGENT,
            requested_mode=BotMode.GUARDED_LIVE,
            evidence=self.healthy(),
            approver_actor_ids=("risk-a", "ops-b"),
        )
        self.assertFalse(decision.allowed)
        self.assertIn("GUARDED_LIVE_DISABLED_BY_PROMOTION_POLICY", decision.blockers)
        self.assertFalse(decision.grants_execution_authority)

    def test_guarded_live_requires_two_distinct_approvers(self):
        decision = evaluate_promotion(
            from_mode=BotMode.EXECUTION_AGENT,
            requested_mode=BotMode.GUARDED_LIVE,
            evidence=self.healthy(),
            approver_actor_ids=("same-person", "same-person"),
            policy=PromotionPolicy(allow_guarded_live=True),
        )
        self.assertFalse(decision.allowed)
        self.assertIn("TWO_PERSON_APPROVAL_REQUIRED", decision.blockers)
        self.assertEqual(decision.distinct_approver_count, 1)

    def test_guarded_live_can_only_become_eligible_when_explicit_policy_and_two_person_gates_pass(self):
        decision = evaluate_promotion(
            from_mode=BotMode.EXECUTION_AGENT,
            requested_mode=BotMode.GUARDED_LIVE,
            evidence=self.healthy(),
            approver_actor_ids=("risk-a", "ops-b"),
            policy=PromotionPolicy(allow_guarded_live=True),
        )
        self.assertTrue(decision.allowed)
        self.assertEqual(decision.distinct_approver_count, 2)
        self.assertFalse(decision.grants_execution_authority)

    def test_runtime_incident_blocks_any_promotion(self):
        evidence = self.healthy(fills=0, outcomes=0)
        evidence = PromotionEvidence(
            **{
                **evidence.__dict__,
                "open_runtime_incidents": 1,
            }
        )
        decision = evaluate_promotion(
            from_mode=BotMode.SIGNAL_ONLY,
            requested_mode=BotMode.ALGORITHMIC_PAPER,
            evidence=evidence,
        )
        self.assertFalse(decision.allowed)
        self.assertIn("OPEN_RUNTIME_INCIDENTS", decision.blockers)


if __name__ == "__main__":
    unittest.main()
