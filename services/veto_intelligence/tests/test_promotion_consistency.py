import unittest
from dataclasses import replace
from veto_intelligence.personal_edge_governance import evaluate_personal_edge_promotion
from veto_intelligence.personal_edge_shadow import PersonalEdgeShadowPerformance

GOOD = PersonalEdgeShadowPerformance(180,50,34,16,28.0,8.0,-4.0,16.0,-.02,.09,20.0,14.0,7.0,7.0,.68,"PROMOTION_REVIEW")


class PromotionConsistencyTests(unittest.TestCase):
    def test_consistent_summary_is_eligible_for_review_only(self):
        self.assertEqual(evaluate_personal_edge_promotion(GOOD).status, "ELIGIBLE_FOR_PILOT")

    def test_forged_aggregate_metrics_cannot_promote(self):
        for change in ({"block_precision": .99}, {"improvement_r": 200},
                       {"drawdown_reduction_r": 100}, {"avoided_loss_r": 100},
                       {"shadow_max_drawdown_r": -1}, {"actual_total_r": None},
                       {"avoided_loss_r": -1}):
            with self.subTest(change=change):
                self.assertEqual(evaluate_personal_edge_promotion(replace(GOOD, **change)).status, "HOLD_SHADOW")

    def test_oversized_numeric_metrics_cannot_crash(self):
        self.assertEqual(evaluate_personal_edge_promotion(replace(GOOD, improvement_r=10**400)).status, "HOLD_SHADOW")

    def test_rounding_residual_is_accepted(self):
        self.assertEqual(evaluate_personal_edge_promotion(replace(GOOD, shadow_total_r=16.0001)).status, "ELIGIBLE_FOR_PILOT")
