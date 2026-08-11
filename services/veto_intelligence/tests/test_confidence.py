import unittest

from veto_intelligence.confidence import decompose_confidence


class ConfidenceTests(unittest.TestCase):
    def test_strong_inputs_can_reach_high_confidence(self):
        f={"data_quality_score":95,"feed_integrity_score":100,"order_flow_imbalance":.9,"microprice_edge_bps":4.0,"depth_imbalance":.8}
        c=decompose_confidence(f,90)
        self.assertEqual(c.status,"HIGH")
        self.assertGreater(c.overall,70)

    def test_broken_feed_caps_overall_confidence(self):
        f={"data_quality_score":95,"feed_integrity_score":20,"order_flow_imbalance":1.0,"microprice_edge_bps":5.0,"depth_imbalance":1.0}
        c=decompose_confidence(f,95)
        self.assertLessEqual(c.overall,35)
        self.assertEqual(c.status,"LOW")

    def test_bad_data_quality_cannot_be_masked_by_structure(self):
        f={"data_quality_score":25,"feed_integrity_score":100,"order_flow_imbalance":1.0,"microprice_edge_bps":5.0,"depth_imbalance":1.0}
        c=decompose_confidence(f,95)
        self.assertLessEqual(c.overall,40)
        self.assertEqual(c.status,"LOW")


if __name__=="__main__": unittest.main()
