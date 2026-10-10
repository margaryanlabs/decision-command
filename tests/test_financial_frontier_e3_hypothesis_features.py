"""E3.7 feature arithmetic: synthetic fixtures only."""
import unittest
from decimal import Decimal

from research.financial_frontier_lab.e3_binance_futures_depth import (
    BinanceDepthError, from_snapshot,
)
from research.financial_frontier_lab.e3_hypothesis_features import (
    book_features, feature_series,
)


class TestHypothesisFeatures(unittest.TestCase):
    def setUp(self):
        self.snapshot = {"lastUpdateId": 100,
                         "bids": [["99", "3"], ["98", "1"]],
                         "asks": [["101", "1"], ["102", "1"]]}
        self.events = [{"U": 101, "u": 101, "pu": 100, "b": [], "a": []}]

    def test_imbalance_and_spread(self):
        result = list(feature_series(self.snapshot, self.events, levels=2))[0]
        self.assertEqual(Decimal(result["imbalance"]), Decimal("0.3333333333333333333333333333"))
        self.assertEqual(Decimal(result["spread_bps"]), Decimal(200))
        self.assertTrue(result["research_only"])

    def test_top_one_levels(self):
        result = list(feature_series(self.snapshot, self.events, levels=1))[0]
        self.assertEqual(Decimal(result["imbalance"]), Decimal("0.5"))

    def test_unbridged_rejected(self):
        with self.assertRaises(BinanceDepthError):
            book_features(from_snapshot(self.snapshot))

    def test_invalid_levels_rejected(self):
        with self.assertRaises(ValueError):
            list(feature_series(self.snapshot, self.events, levels=0))

    def test_stale_event_does_not_produce_feature(self):
        stale = {"U": 90, "u": 99, "pu": 89, "b": [], "a": []}
        self.assertEqual(len(list(feature_series(self.snapshot,
                                                [stale] + self.events))), 1)


if __name__ == "__main__":
    unittest.main()
