import unittest
from decimal import Decimal

from veto_intelligence.adaptive_factor_weights import FactorWeightChange, FactorWeightProposal, WeightProposalState
from veto_intelligence.model_weight_governance import (
    WeightEvaluationEvidence,
    WeightPromotionDecision,
    evaluate_weight_promotion,
)
from veto_intelligence.proof_of_edge import ProofVerdict


class ModelWeightGovernanceTests(unittest.TestCase):
    def proposal(self, state=WeightProposalState.ACCEPT):
        return FactorWeightProposal(
            state=state,
            changes=(
                FactorWeightChange(
                    "liquidity",
                    Decimal("0.50"),
                    Decimal("0.55"),
                    Decimal("0.05"),
                    ("STABLE_EDGE_CREATING_FACTOR",),
                ),
            ),
            normalized_weights=(("liquidity", Decimal("1")),),
            reason_codes=(),
        )

    def evidence(self, **kwargs):
        values = dict(
            baseline_proof=ProofVerdict.VALID,
            challenger_proof=ProofVerdict.STRONG,
            baseline_mean_net_bps=Decimal("1.00"),
            challenger_mean_net_bps=Decimal("1.50"),
            baseline_ece=Decimal("0.08"),
            challenger_ece=Decimal("0.07"),
            shadow_sample_size=500,
            quarantined_factors=(),
            operator_approved=True,
        )
        values.update(kwargs)
        return WeightEvaluationEvidence(**values)

    def test_good_challenger_can_be_promoted_with_approval(self):
        result = evaluate_weight_promotion(proposal=self.proposal(), evidence=self.evidence())
        self.assertEqual(result.decision, WeightPromotionDecision.APPROVE_PROMOTION)

    def test_operator_approval_is_mandatory(self):
        result = evaluate_weight_promotion(
            proposal=self.proposal(),
            evidence=self.evidence(operator_approved=False),
        )
        self.assertEqual(result.decision, WeightPromotionDecision.CHALLENGER_ONLY)
        self.assertIn("OPERATOR_APPROVAL_REQUIRED", result.reason_codes)

    def test_quarantined_factor_blocks_promotion(self):
        result = evaluate_weight_promotion(
            proposal=self.proposal(),
            evidence=self.evidence(quarantined_factors=("macro",)),
        )
        self.assertEqual(result.decision, WeightPromotionDecision.CHALLENGER_ONLY)
        self.assertIn("QUARANTINED_FACTOR_PRESENT", result.reason_codes)

    def test_small_shadow_sample_blocks_promotion(self):
        result = evaluate_weight_promotion(
            proposal=self.proposal(),
            evidence=self.evidence(shadow_sample_size=50),
        )
        self.assertEqual(result.decision, WeightPromotionDecision.CHALLENGER_ONLY)
        self.assertIn("INSUFFICIENT_CHALLENGER_SHADOW_SAMPLE", result.reason_codes)

    def test_rejected_proposal_never_reaches_challenger(self):
        result = evaluate_weight_promotion(
            proposal=self.proposal(WeightProposalState.REJECT),
            evidence=self.evidence(),
        )
        self.assertEqual(result.decision, WeightPromotionDecision.REJECT)


if __name__ == "__main__":
    unittest.main()
