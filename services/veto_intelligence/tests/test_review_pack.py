import unittest

from veto_intelligence.review_pack import recommend_review


class ReviewPackTests(unittest.TestCase):
    def test_small_sample_holds(self):
        status,_=recommend_review(observations=80,mean_edge=4,hit_rate=.6,wilson_low=.55,walk_forward_edge=3,decay_status="STABLE",stable_regimes=3)
        self.assertEqual(status,"HOLD_REVIEW")

    def test_negative_oos_recommends_retire_review(self):
        status,_=recommend_review(observations=400,mean_edge=-1,hit_rate=.49,wilson_low=.44,walk_forward_edge=-.5,decay_status="STABLE",stable_regimes=1)
        self.assertEqual(status,"RETIRE_REVIEW")

    def test_decay_recommends_retire_review(self):
        status,_=recommend_review(observations=400,mean_edge=4,hit_rate=.58,wilson_low=.53,walk_forward_edge=2,decay_status="MATERIAL_DECAY",stable_regimes=3)
        self.assertEqual(status,"RETIRE_REVIEW")

    def test_mature_evidence_requires_manual_promotion_review(self):
        status,reasons=recommend_review(observations=420,mean_edge=4.2,hit_rate=.58,wilson_low=.53,walk_forward_edge=2.1,decay_status="STABLE",stable_regimes=3)
        self.assertEqual(status,"PROMOTION_REVIEW")
        self.assertTrue(any("Manual" in reason for reason in reasons))

    def test_positive_immature_evidence_suggests_extension_only(self):
        status,_=recommend_review(observations=220,mean_edge=2.5,hit_rate=.54,wilson_low=.49,walk_forward_edge=1.2,decay_status="STABLE",stable_regimes=1)
        self.assertEqual(status,"EXTEND_REVIEW")


if __name__ == "__main__":
    unittest.main()
