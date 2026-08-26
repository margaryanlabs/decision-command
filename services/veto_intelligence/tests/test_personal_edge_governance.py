import unittest

from veto_intelligence.personal_edge_governance import evaluate_personal_edge_promotion
from veto_intelligence.personal_edge_shadow import PersonalEdgeShadowPerformance


class PersonalEdgeGovernanceTests(unittest.TestCase):
    def _perf(self, **overrides):
        data=dict(
            n=180,blocked_n=50,avoided_loss_n=34,missed_opportunity_n=16,
            avoided_loss_r=28.0,missed_opportunity_r=8.0,actual_total_r=-4.0,
            shadow_total_r=16.0,actual_mean_r=-0.02,shadow_mean_r=0.09,
            improvement_r=20.0,actual_max_drawdown_r=14.0,shadow_max_drawdown_r=7.0,
            drawdown_reduction_r=7.0,block_precision=0.68,sample_status="PROMOTION_REVIEW",
        )
        data.update(overrides)
        return PersonalEdgeShadowPerformance(**data)

    def test_strong_shadow_track_record_is_only_pilot_eligible(self):
        result=evaluate_personal_edge_promotion(self._perf())
        self.assertEqual(result.status,"ELIGIBLE_FOR_PILOT")

    def test_low_precision_stays_shadow(self):
        result=evaluate_personal_edge_promotion(self._perf(block_precision=0.52))
        self.assertEqual(result.status,"HOLD_SHADOW")
        self.assertIn("BLOCK_PRECISION_TOO_LOW",result.reasons)

    def test_insufficient_sample_stays_shadow(self):
        result=evaluate_personal_edge_promotion(self._perf(n=80,blocked_n=18,sample_status="OBSERVED"))
        self.assertEqual(result.status,"HOLD_SHADOW")

if __name__ == "__main__": unittest.main()
