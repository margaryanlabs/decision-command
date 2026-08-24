import unittest

from veto_intelligence.decision_thesis_lifecycle import ThesisState
from veto_intelligence.proof_of_edge import ProofVerdict
from veto_intelligence.thesis_reentry_gate import ReentryAuthority, evaluate_reentry


class ThesisReentryGateTests(unittest.TestCase):
    def test_same_decision_after_invalidation_is_blocked(self):
        result = evaluate_reentry(
            prior_thesis_state=ThesisState.INVALIDATED,
            prior_decision_id="dec-1",
            new_decision_id="dec-1",
            new_thesis_id="th-2",
            proof_verdict=ProofVerdict.STRONG,
            same_regime_proof=True,
        )
        self.assertEqual(result.authority, ReentryAuthority.BLOCK)

    def test_new_decision_without_proof_is_shadow_only(self):
        result = evaluate_reentry(
            prior_thesis_state=ThesisState.INVALIDATED,
            prior_decision_id="dec-1",
            new_decision_id="dec-2",
            new_thesis_id="th-2",
            proof_verdict=ProofVerdict.INSUFFICIENT,
            same_regime_proof=False,
        )
        self.assertEqual(result.authority, ReentryAuthority.SHADOW_ONLY)

    def test_new_decision_with_same_regime_proof_is_eligible(self):
        result = evaluate_reentry(
            prior_thesis_state=ThesisState.INVALIDATED,
            prior_decision_id="dec-1",
            new_decision_id="dec-2",
            new_thesis_id="th-2",
            proof_verdict=ProofVerdict.VALID,
            same_regime_proof=True,
        )
        self.assertEqual(result.authority, ReentryAuthority.ELIGIBLE)


if __name__ == "__main__":
    unittest.main()
