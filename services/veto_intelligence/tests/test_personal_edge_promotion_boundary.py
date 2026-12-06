import unittest
from dataclasses import replace
from veto_intelligence.personal_edge_governance import evaluate_personal_edge_promotion
from veto_intelligence.personal_edge_shadow import PersonalEdgeShadowPerformance


GOOD = PersonalEdgeShadowPerformance(180,50,34,16,28.0,8.0,-4.0,16.0,-.02,.09,20.0,14.0,7.0,7.0,.68,"PROMOTION_REVIEW")


class PromotionBoundaryTests(unittest.TestCase):
    def test_nonfinite_or_out_of_range_metrics_do_not_promote(self):
        for change in ({"block_precision":float("nan")},{"block_precision":1.1},
                       {"improvement_r":float("inf")},{"drawdown_reduction_r":float("nan")},
                       {"block_precision":True},{"actual_total_r":float("nan")}):
            with self.subTest(change=change):
                r=evaluate_personal_edge_promotion(replace(GOOD,**change))
                self.assertEqual(r.status,"HOLD_SHADOW")

    def test_inconsistent_counts_do_not_promote(self):
        for change in ({"n":180.0},{"blocked_n":181},{"avoided_loss_n":51},
                       {"missed_opportunity_n":17},{"avoided_loss_n":True}):
            with self.subTest(change=change):
                self.assertEqual(evaluate_personal_edge_promotion(replace(GOOD,**change)).status,"HOLD_SHADOW")

    def test_invalid_policy_never_weakens_admission(self):
        for policy in ({"minimum_sample":0},{"minimum_blocked":True},
                       {"minimum_block_precision":float("nan")},{"minimum_improvement_r":-1},
                       {"minimum_drawdown_reduction_r":float("inf")}):
            with self.subTest(policy=policy):
                self.assertEqual(evaluate_personal_edge_promotion(GOOD,**policy).status,"HOLD_SHADOW")

    def test_valid_controls_remain_eligible_or_hold(self):
        self.assertEqual(evaluate_personal_edge_promotion(GOOD).status,"ELIGIBLE_FOR_PILOT")
        self.assertEqual(evaluate_personal_edge_promotion(GOOD,minimum_sample=200).status,"HOLD_SHADOW")
