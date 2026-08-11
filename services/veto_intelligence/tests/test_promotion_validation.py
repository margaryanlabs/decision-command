import unittest
from veto_intelligence.promotion import evaluate_promotion

ELIGIBLE=[
 {"action":"SETUP_OBSERVABLE","direction":"long","horizon":"5m","eligible_for_review":True,"wilson_low":.61,"mean_edge_bps":8,"n":150},
 {"action":"SETUP_OBSERVABLE","direction":"long","horizon":"30m","eligible_for_review":True,"wilson_low":.60,"mean_edge_bps":7,"n":150},
]

class PromotionValidationTests(unittest.TestCase):
    def test_decay_blocks_review(self):
        validation=[
            {"action":"SETUP_OBSERVABLE","direction":"long","horizon":"5m","walk_forward_folds":2,"walk_forward_mean_edge_bps":5,"walk_forward_hit_rate":.6,"decay_status":"DECAY"},
            {"action":"SETUP_OBSERVABLE","direction":"long","horizon":"30m","walk_forward_folds":2,"walk_forward_mean_edge_bps":4,"walk_forward_hit_rate":.6,"decay_status":"STABLE"},
        ]
        d=evaluate_promotion(ELIGIBLE,validation)
        self.assertEqual(d.status,"HOLD_SHADOW")
        self.assertTrue(any("decay" in r.lower() for r in d.reasons))

    def test_positive_validation_can_be_review_ready(self):
        validation=[
            {"action":"SETUP_OBSERVABLE","direction":"long","horizon":"5m","walk_forward_folds":2,"walk_forward_mean_edge_bps":5,"walk_forward_hit_rate":.6,"decay_status":"STABLE"},
            {"action":"SETUP_OBSERVABLE","direction":"long","horizon":"30m","walk_forward_folds":2,"walk_forward_mean_edge_bps":4,"walk_forward_hit_rate":.58,"decay_status":"STABLE"},
        ]
        d=evaluate_promotion(ELIGIBLE,validation)
        self.assertEqual(d.status,"REVIEW_READY")
        self.assertTrue(d.review_required)

if __name__=="__main__": unittest.main()
