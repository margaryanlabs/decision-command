from datetime import datetime, timedelta, timezone
import unittest

from veto_intelligence.data_quality import assess_data_quality
from veto_intelligence.models import BookTop, TradeEvent
from veto_intelligence.venue_context import VenueContext


NOW = datetime.now(timezone.utc)


def book(ts=NOW, bid=100.0, ask=100.02, qty=1000.0):
    return BookTop("bybit", "BTC", ts, [(bid, qty), (bid-0.01, qty)], [(ask, qty), (ask+0.01, qty)], received_ts=ts)


def venues(prices):
    names = ["bybit", "binance", "okx", "hyperliquid"]
    return [VenueContext(names[i], "BTC", p-0.01, p+0.01, p, 0.0, 1_000_000.0) for i, p in enumerate(prices)]


def trades(order=True):
    xs=[]
    for i in range(20):
        ts = NOW + timedelta(milliseconds=i*10)
        xs.append(TradeEvent("bybit", "BTC", ts, 100.0+i*0.001, 1.0, "buy" if i%2==0 else "sell", received_ts=ts))
    if not order:
        xs[5], xs[6] = xs[6], xs[5]
        xs[10], xs[11] = xs[11], xs[10]
        xs[15], xs[16] = xs[16], xs[15]
    return xs


class DataQualityTests(unittest.TestCase):
    def test_good_multi_venue_feed(self):
        q = assess_data_quality(book(), trades(), venues([100.00,100.01,99.99,100.00]), now=NOW)
        self.assertEqual(q.status, "GOOD")
        self.assertGreaterEqual(q.score, 90)
        self.assertEqual(q.execution_gate, "PASS")

    def test_stale_book_is_invalid(self):
        q = assess_data_quality(book(NOW-timedelta(seconds=20)), trades(), venues([100,100,100,100]), now=NOW)
        self.assertEqual(q.status, "INVALID")
        self.assertEqual(q.execution_gate, "VETO")

    def test_crossed_book_is_invalid(self):
        q = assess_data_quality(book(bid=100.1, ask=100.0), trades(), venues([100,100,100,100]), now=NOW)
        self.assertEqual(q.status, "INVALID")
        self.assertEqual(q.book_sanity_score, 0)

    def test_broken_venue_consensus_degrades_quality(self):
        q = assess_data_quality(book(), trades(), venues([100.0,100.01,100.0,101.0]), now=NOW)
        self.assertLess(q.consensus_score, 50)
        self.assertIn(q.status, {"DEGRADED", "INVALID"})

    def test_out_of_order_trades_reduce_order_score(self):
        q = assess_data_quality(book(), trades(False), venues([100,100,100,100]), now=NOW)
        self.assertLess(q.trade_order_score, 100)


if __name__ == "__main__":
    unittest.main()
