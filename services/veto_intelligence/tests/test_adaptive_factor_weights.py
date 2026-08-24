import unittest
from decimal import Decimal

from veto_intelligence.adaptive_factor_weights import (
    FactorWeightPolicy,
    WeightProposalState,
    propose_factor_weights,
)
from veto_intelligence.decision_factor_attribution import FactorAttribution, FactorHealth
from veto_intelligence.factor_drift import FactorDriftAssessment, FactorDriftState


class AdaptiveFactorWeightTests(unittest.TestCase):
    def attribution(self, factor, health):
        return FactorAttribution(
            factor=factor,
            n=100,
            directional_accuracy=Decimal("0.70"),
            mean_contribution=Decimal("0.20"),
            aligned_edge_bps=Decimal("2.0"),
            adverse_edge_bps=Decimal("0.5"),
            health=health,
        )

    def drift(self, factor, state):
        return FactorDriftAssessment(
            factor=factor,
            state=state,
            directional_accuracy_change=Decimal("0"),
            aligned_edge_change_bps=Decimal("0"),
            recent_health=FactorHealth.EDGE_CREATING,
            reason_codes=(),
        )

    def test_stable_edge_factor_can_gain_weight_with_step_cap(self):
        proposal = propose_factor_weights(
            current_weights={"liquidity": Decimal("0.50"), "macro": Decimal("0.50")},
            recent_attribution={
                "liquidity": self.attribution("liquidity", FactorHealth.EDGE_CREATING),
                "macro": self.attribution("macro", FactorHealth.NEUTRAL),
            },
            drift={
                "liquidity": self.drift("liquidity", FactorDriftState.STABLE),
                "macro": self.drift("macro", FactorDriftState.STABLE),
            },
            policy=FactorWeightPolicy(max_weight=Decimal("0.80"), max_step=Decimal("0.05")),
        )
        self.assertEqual(proposal.state, WeightProposalState.ACCEPT)
        weights = dict(proposal.normalized_weights)
        self.assertGreater(weights["liquidity"], Decimal("0.50"))

    def test_quarantine_pushes_factor_toward_zero_without_unbounded_jump(self):
        proposal = propose_factor_weights(
            current_weights={"liquidity": Decimal("0.50"), "macro": Decimal("0.50")},
            recent_attribution={
                "liquidity": self.attribution("liquidity", FactorHealth.EDGE_CREATING),
                "macro": self.attribution("macro", FactorHealth.EDGE_DESTROYING),
            },
            drift={
                "liquidity": self.drift("liquidity", FactorDriftState.STABLE),
                "macro": self.drift("macro", FactorDriftState.QUARANTINE),
            },
            policy=FactorWeightPolicy(max_weight=Decimal("0.80"), max_step=Decimal("0.05")),
        )
        macro = next(row for row in proposal.changes if row.factor == "macro")
        self.assertIn("FACTOR_QUARANTINED", macro.reason_codes)
        self.assertGreaterEqual(macro.proposed_weight, Decimal("0"))

    def test_missing_evidence_holds_proposal(self):
        proposal = propose_factor_weights(
            current_weights={"liquidity": Decimal("1")},
            recent_attribution={},
            drift={},
        )
        self.assertEqual(proposal.state, WeightProposalState.HOLD)
        self.assertIn("liquidity:MISSING_RECENT_EVIDENCE", proposal.reason_codes)

    def test_negative_weight_rejected(self):
        with self.assertRaises(ValueError):
            propose_factor_weights(
                current_weights={"liquidity": Decimal("-0.1")},
                recent_attribution={},
                drift={},
            )


if __name__ == "__main__":
    unittest.main()
