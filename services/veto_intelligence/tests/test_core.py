import unittest
from datetime import datetime, timezone

from veto_intelligence.features import RollingFeatureState, book_metrics, build_features
from veto_intelligence.models import BookTop
from veto_intelligence.safety import score_market, tactical_action


class CoreMathTests(unittest.TestCase):
    def test_book_imbalance_and_microprice(self):
        book = BookTop(
            "bybit", "BTC", datetime.now(timezone.utc),
            [(100.0, 10.0), (99.95, 8.0)],
            [(100.1, 2.0), (100.15, 3.0)],
        )
        m = book_metrics(book)
        self.assertGreater(m["depth_imbalance"], 0)
        self.assertGreater(m["microprice"], m["mid"])
        self.assertGreater(m["spread_bps"], 0)

    def test_safety_veto_on_extreme_risk(self):
        features = {
            "market_integrity_score": 15,
            "liquidity_vacuum_z": 4,
            "spread_bps": 12,
            "crowding_score": 95,
            "liquidation_pressure_z": 4,
            "liquidation_skew": 0.9,
            "volatility_shock_z": 4,
            "order_flow_imbalance": -0.95,
            "microprice_edge_bps": -5,
            "venue_dislocation_bps": 25,
        }
        score = score_market(features)
        self.assertEqual(score.verdict, "VETO")
        action, confidence = tactical_action(score)
        self.assertEqual(action, "SKIP")
        self.assertGreaterEqual(confidence, 0.9)

    def test_cold_start_does_not_fake_zscores(self):
        state = RollingFeatureState.create()
        book = BookTop("bybit", "BTC", datetime.now(timezone.utc), [(100, 2)], [(100.1, 2)])
        features = build_features(book, [], [], state=state)
        self.assertEqual(features["liquidation_pressure_z"], 0)
        self.assertEqual(features["oi_shock_z"], 0)


if __name__ == "__main__":
    unittest.main()
