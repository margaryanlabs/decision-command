import unittest

from veto_intelligence.attribution import summarize_attribution
from veto_intelligence.regime import classify_regime


class RegimeAttributionTests(unittest.TestCase):
    def test_volatility_shock_has_priority(self):
        self.assertEqual(classify_regime({"volatility_shock_z":3.0,"order_flow_imbalance":.8,"microprice_edge_bps":2}),"VOLATILITY_SHOCK")

    def test_flow_trend_requires_flow_and_microprice(self):
        self.assertEqual(classify_regime({"order_flow_imbalance":.5,"microprice_edge_bps":1.5}),"FLOW_TREND")

    def test_balanced_is_default(self):
        self.assertEqual(classify_regime({}),"BALANCED")

    def test_attribution_detects_monotonic_association(self):
        xs=[float(i) for i in range(40)]
        edges=[x*.5 for x in xs]
        row=summarize_attribution("ofi","long","5m",xs,edges)
        self.assertEqual(row.status,"ASSOCIATED")
        self.assertIsNotNone(row.pearson_r)
        assert row.pearson_r is not None
        self.assertGreater(row.pearson_r,.9)

    def test_attribution_requires_sample(self):
        row=summarize_attribution("ofi","long","5m",[1,2,3],[1,2,3])
        self.assertEqual(row.status,"INSUFFICIENT")


if __name__=="__main__":
    unittest.main()
