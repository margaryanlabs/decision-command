import unittest

from veto_intelligence.promotion import evaluate_promotion


class PromotionTests(unittest.TestCase):
    def test_single_bucket_stays_shadow(self):
        decision=evaluate_promotion([{"direction":"long","horizon":"5m","eligible_for_review":True,"wilson_low":.60,"mean_edge_bps":8,"n":200}])
        self.assertEqual(decision.status,"HOLD_SHADOW")
        self.assertFalse(decision.review_required)

    def test_multi_horizon_mature_evidence_can_request_manual_review(self):
        decision=evaluate_promotion([
            {"direction":"long","horizon":"5m","eligible_for_review":True,"wilson_low":.59,"mean_edge_bps":7,"n":140},
            {"direction":"long","horizon":"30m","eligible_for_review":True,"wilson_low":.57,"mean_edge_bps":12,"n":130},
        ])
        self.assertEqual(decision.status,"REVIEW_READY")
        self.assertTrue(decision.review_required)

    def test_fragile_wilson_bound_blocks_review(self):
        decision=evaluate_promotion([
            {"direction":"short","horizon":"5m","eligible_for_review":True,"wilson_low":.53,"mean_edge_bps":6,"n":160},
            {"direction":"short","horizon":"30m","eligible_for_review":True,"wilson_low":.58,"mean_edge_bps":9,"n":160},
        ])
        self.assertEqual(decision.status,"HOLD_SHADOW")
        self.assertFalse(decision.review_required)


if __name__=="__main__":
    unittest.main()
