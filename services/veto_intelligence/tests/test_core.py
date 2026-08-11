import unittest
from datetime import datetime, timezone

from veto_intelligence.features import RollingFeatureState, book_metrics, build_features
from veto_intelligence.models import BookTop, TradeEvent
from veto_intelligence.safety import score_market, tactical_action
from veto_intelligence.venue_context import VenueContext, consensus_metrics


class CoreMathTests(unittest.TestCase):
    def test_book_imbalance_and_microprice(self):
        book=BookTop("bybit","BTC",datetime.now(timezone.utc),[(100.0,10.0),(99.95,8.0)],[(100.1,2.0),(100.15,3.0)])
        m=book_metrics(book)
        self.assertGreater(m["depth_imbalance"],0);self.assertGreater(m["microprice"],m["mid"]);self.assertGreater(m["spread_bps"],0)

    def test_safety_veto_on_extreme_risk(self):
        features={"market_integrity_score":15,"liquidity_vacuum_z":4,"spread_bps":12,"crowding_score":95,"liquidation_pressure_z":4,"liquidation_skew":.9,"volatility_shock_z":4,"order_flow_imbalance":-.95,"microprice_edge_bps":-5,"venue_dislocation_bps":25,"quote_churn_z":3,"cvd_price_divergence":.9}
        score=score_market(features);self.assertEqual(score.verdict,"VETO");action,confidence=tactical_action(score);self.assertEqual(action,"SKIP");self.assertGreaterEqual(confidence,.9)

    def test_cold_start_does_not_fake_zscores(self):
        state=RollingFeatureState.create();book=BookTop("bybit","BTC",datetime.now(timezone.utc),[(100,2)],[(100.1,2)]);features=build_features(book,[],[],state=state)
        self.assertEqual(features["liquidation_pressure_z"],0);self.assertEqual(features["oi_shock_z"],0);self.assertEqual(features["quote_churn_z"],0)

    def test_price_flow_divergence(self):
        now=datetime.now(timezone.utc);book=BookTop("bybit","BTC",now,[(100,3)],[(100.1,3)]);trades=[TradeEvent("bybit","BTC",now,100.05,5,"sell")]
        features=build_features(book,trades,[],state=RollingFeatureState.create(),return_bps=4)
        self.assertGreater(features["cvd_price_divergence"],.5)

    def test_multi_venue_consensus(self):
        rows=[VenueContext("bybit","BTC",9999,10001,10000,.0001,1_000_000),VenueContext("binance","BTC",10000,10002,10001,.0002,2_000_000),VenueContext("okx","BTC",10049,10051,10050,.0001,1_500_000)]
        m=consensus_metrics(rows)
        self.assertEqual(m["venue_count"],2)
        self.assertEqual(m["excluded_venue_count"],1)
        self.assertLess(m["venue_dislocation_bps"],5)
        self.assertEqual(m["oi_total_usd"],3_000_000)


if __name__=="__main__":unittest.main()