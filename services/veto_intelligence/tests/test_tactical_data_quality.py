import unittest

from veto_intelligence.safety import SafetyScore
from veto_intelligence.tactical import build_tactical_signal


class TacticalDataQualityTests(unittest.TestCase):
    def _safety(self):
        return SafetyScore(85,10,10,10,10,10,10,10,"CLEAN",["clean"],[])

    def test_invalid_data_forces_skip_and_low_confidence(self):
        features={"order_flow_imbalance":.7,"microprice_edge_bps":2.0,"depth_imbalance":.5,"cvd_price_divergence":0.0,"liquidation_skew":0.0,"data_quality_score":20.0,"data_quality_status":"INVALID"}
        signal=build_tactical_signal(features,self._safety())
        self.assertEqual(signal.action,"SKIP")
        self.assertLessEqual(signal.confidence,.20)
        self.assertLessEqual(signal.setup_quality,20.0)

    def test_degraded_data_forces_wait_and_caps_confidence(self):
        features={"order_flow_imbalance":.7,"microprice_edge_bps":2.0,"depth_imbalance":.5,"cvd_price_divergence":0.0,"liquidation_skew":0.0,"data_quality_score":60.0,"data_quality_status":"DEGRADED"}
        signal=build_tactical_signal(features,self._safety())
        self.assertEqual(signal.action,"WAIT_OR_REDUCE")
        self.assertLessEqual(signal.confidence,.49)
        self.assertLessEqual(signal.setup_quality,60.0)


if __name__=="__main__":
    unittest.main()
