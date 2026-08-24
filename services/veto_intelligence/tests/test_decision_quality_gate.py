import unittest
from decimal import Decimal

from veto_intelligence.decision_quality_gate import DecisionQualityAuthority, evaluate_decision_quality
from veto_intelligence.factor_drift import FactorDriftAssessment, FactorDriftState
from veto_intelligence.proof_of_edge import ProofReport, ProofVerdict


class DecisionQualityGateTests(unittest.TestCase):
    def proof(self, verdict=ProofVerdict.VALID):
        return ProofReport(
            n=200,
            mean_net_bps=Decimal("1"),
            win_rate=Decimal("0.6"),
            expected_calibration_error=Decimal("0.05"),
            false_veto_rate=Decimal("0.1"),
            prevented_loss_bps=Decimal("50"),
            regime_performance=(),
            strategy_performance=(),
            calibration=(),
            verdict=verdict,
            reasons=(),
        )

    def drift(self, factor, state):
        return FactorDriftAssessment(
            factor=factor,
            state=state,
            directional_accuracy_change=Decimal("-0.1"),
            aligned_edge_change_bps=Decimal("-0.5"),
            recent_health=None,
            reason_codes=(),
        )

    def test_weak_proof_blocks(self):
        directive = evaluate_decision_quality(proof=self.proof(ProofVerdict.WEAK), factor_drift=())
        self.assertEqual(directive.authority, DecisionQualityAuthority.BLOCK)
        self.assertEqual(directive.confidence_multiplier, Decimal("0"))

    def test_insufficient_proof_is_shadow_only(self):
        directive = evaluate_decision_quality(proof=self.proof(ProofVerdict.INSUFFICIENT), factor_drift=())
        self.assertEqual(directive.authority, DecisionQualityAuthority.SHADOW_ONLY)

    def test_quarantined_factor_reduces_confidence(self):
        directive = evaluate_decision_quality(
            proof=self.proof(),
            factor_drift=(self.drift("macro", FactorDriftState.QUARANTINE),),
        )
        self.assertEqual(directive.authority, DecisionQualityAuthority.REDUCED)
        self.assertEqual(directive.confidence_multiplier, Decimal("0.50"))
        self.assertIn("macro", directive.quarantined_factors)

    def test_watch_factor_reduces_confidence(self):
        directive = evaluate_decision_quality(
            proof=self.proof(),
            factor_drift=(self.drift("liquidity", FactorDriftState.WATCH),),
        )
        self.assertEqual(directive.authority, DecisionQualityAuthority.REDUCED)
        self.assertEqual(directive.confidence_multiplier, Decimal("0.75"))

    def test_clean_valid_proof_allows_normal_authority(self):
        directive = evaluate_decision_quality(proof=self.proof(), factor_drift=())
        self.assertEqual(directive.authority, DecisionQualityAuthority.NORMAL)
        self.assertEqual(directive.confidence_multiplier, Decimal("1"))


if __name__ == "__main__":
    unittest.main()
