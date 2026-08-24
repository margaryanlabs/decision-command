import unittest
from decimal import Decimal

from veto_intelligence.proof_of_edge import ProofVerdict
from veto_intelligence.regime_model_governance import (
    MarketRegime,
    RegimeAuthority,
    RegimeProofAssessment,
)
from veto_intelligence.regime_transition_guard import TransitionAction, evaluate_regime_transition


class RegimeTransitionGuardTests(unittest.TestCase):
    def test_same_regime_keeps_risk(self):
        result = evaluate_regime_transition(
            from_regime=MarketRegime.TREND,
            to_regime=MarketRegime.TREND,
            target_assessment=None,
        )
        self.assertEqual(result.action, TransitionAction.KEEP)
        self.assertEqual(result.risk_multiplier, Decimal("1"))

    def test_unproven_new_regime_goes_shadow_only(self):
        result = evaluate_regime_transition(
            from_regime=MarketRegime.TREND,
            to_regime=MarketRegime.CRISIS,
            target_assessment=None,
        )
        self.assertEqual(result.action, TransitionAction.SHADOW_ONLY)
        self.assertEqual(result.risk_multiplier, Decimal("0"))

    def test_assisted_target_regime_reduces_risk(self):
        assessment = RegimeProofAssessment(
            regime=MarketRegime.EVENT,
            authority=RegimeAuthority.ASSISTED,
            proof_verdict=ProofVerdict.VALID,
            sample_size=250,
            reason_codes=(),
        )
        result = evaluate_regime_transition(
            from_regime=MarketRegime.RANGE,
            to_regime=MarketRegime.EVENT,
            target_assessment=assessment,
        )
        self.assertEqual(result.action, TransitionAction.REDUCE)
        self.assertEqual(result.risk_multiplier, Decimal("0.50"))

    def test_blocked_target_regime_halts_new_risk(self):
        assessment = RegimeProofAssessment(
            regime=MarketRegime.LIQUIDITY_STRESS,
            authority=RegimeAuthority.BLOCKED,
            proof_verdict=ProofVerdict.WEAK,
            sample_size=300,
            reason_codes=("REGIME_PROOF_WEAK",),
        )
        result = evaluate_regime_transition(
            from_regime=MarketRegime.TREND,
            to_regime=MarketRegime.LIQUIDITY_STRESS,
            target_assessment=assessment,
        )
        self.assertEqual(result.action, TransitionAction.HALT_NEW_RISK)


if __name__ == "__main__":
    unittest.main()
