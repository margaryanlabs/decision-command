import unittest
from decimal import Decimal

from veto_intelligence.canary_gate import CanaryDirective, CanaryState
from veto_intelligence.champion_challenger import TransitionDecision
from veto_intelligence.edge_decay_detector import EdgeDecayAssessment
from veto_intelligence.proof_firewall import MaximumExecutionStage, evaluate_proof_firewall


class ProofFirewallTests(unittest.TestCase):
    def edge(self, state="STABLE"):
        return EdgeDecayAssessment(
            state=state,
            baseline_n=100,
            recent_n=40,
            baseline_mean_bps=Decimal("3"),
            recent_mean_bps=Decimal("2" if state != "DECAYED" else "-1"),
            baseline_win_rate=Decimal("0.58"),
            recent_win_rate=Decimal("0.55" if state != "DECAYED" else "0.30"),
            edge_retention=Decimal("0.67" if state != "DECAYED" else "-0.33"),
            hit_rate_drop=Decimal("0.03" if state != "DECAYED" else "0.28"),
            calibration_shift=None,
            reason="test",
        )

    def test_revoked_strategy_is_forced_back_to_paper(self):
        directive = evaluate_proof_firewall(
            strategy_transition=TransitionDecision("REVOKE", "REJECTED", "degraded"),
            edge_decay=self.edge(),
            canary=CanaryDirective(CanaryState.ELIGIBLE, 0.01, ()),
        )
        self.assertEqual(directive.maximum_stage, MaximumExecutionStage.PAPER)
        self.assertFalse(directive.proof_valid)

    def test_decayed_edge_is_forced_back_to_paper(self):
        directive = evaluate_proof_firewall(
            strategy_transition=TransitionDecision("KEEP", "CHAMPION", "ok"),
            edge_decay=self.edge("DECAYED"),
            canary=CanaryDirective(CanaryState.ELIGIBLE, 0.01, ()),
        )
        self.assertEqual(directive.maximum_stage, MaximumExecutionStage.PAPER)
        self.assertIn("EDGE_DECAYED", directive.reasons)

    def test_champion_without_canary_proof_is_assisted_only(self):
        directive = evaluate_proof_firewall(
            strategy_transition=TransitionDecision("KEEP", "CHAMPION", "ok"),
            edge_decay=self.edge(),
            canary=CanaryDirective(CanaryState.BLOCKED, 0.0, ("INSUFFICIENT_PAPER_SAMPLE",)),
        )
        self.assertEqual(directive.maximum_stage, MaximumExecutionStage.ASSISTED)
        self.assertIn("INSUFFICIENT_PAPER_SAMPLE", directive.reasons)

    def test_only_stable_champion_with_canary_proof_reaches_live_canary(self):
        directive = evaluate_proof_firewall(
            strategy_transition=TransitionDecision("KEEP", "CHAMPION", "ok"),
            edge_decay=self.edge(),
            canary=CanaryDirective(CanaryState.ELIGIBLE, 0.01, ()),
        )
        self.assertEqual(directive.maximum_stage, MaximumExecutionStage.LIVE_CANARY)
        self.assertTrue(directive.proof_valid)
        self.assertEqual(directive.reasons, ())


if __name__ == "__main__":
    unittest.main()
