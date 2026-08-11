import unittest
from datetime import datetime, timedelta, timezone

from veto_intelligence.data_quality import assess_data_quality
from veto_intelligence.models import BookTop, TradeEvent
from veto_intelligence.venue_context import VenueContext


class TimeIntegrityTests(unittest.TestCase):
    def venues(self):
        return [
            VenueContext("bybit","BTC",9999,10001,10000,0,1_000_000),
            VenueContext("binance","BTC",9999,10001,10000,0,1_000_000),
            VenueContext("okx","BTC",9999,10001,10000,0,1_000_000),
            VenueContext("hyperliquid","BTC",9999,10001,10000,0,1_000_000),
        ]

    def book(self, ts, received_ts):
        return BookTop("bybit","BTC",ts,[(9999,20)],[(10001,20)],received_ts=received_ts)

    def test_future_book_timestamp_is_invalid(self):
        now=datetime.now(timezone.utc)
        q=assess_data_quality(self.book(now+timedelta(seconds=3),now),[],self.venues(),now=now)
        self.assertEqual(q.status,"INVALID")
        self.assertEqual(q.time_integrity_score,0)

    def test_extreme_transport_lag_is_invalid(self):
        now=datetime.now(timezone.utc)
        q=assess_data_quality(self.book(now-timedelta(seconds=12),now),[],self.venues(),now=now)
        self.assertEqual(q.status,"INVALID")
        self.assertEqual(q.time_integrity_score,0)

    def test_moderate_transport_lag_degrades(self):
        now=datetime.now(timezone.utc)
        event_ts=now-timedelta(seconds=3)
        q=assess_data_quality(self.book(event_ts,now),[],self.venues(),now=now)
        self.assertEqual(q.status,"DEGRADED")
        self.assertEqual(q.time_integrity_score,70)

    def test_future_trade_timestamp_is_invalid(self):
        now=datetime.now(timezone.utc)
        book=self.book(now,now)
        trade=TradeEvent("bybit","BTC",now+timedelta(seconds=3),10000,1,"buy",received_ts=now)
        q=assess_data_quality(book,[trade],self.venues(),now=now)
        self.assertEqual(q.status,"INVALID")
        self.assertEqual(q.time_integrity_score,0)


if __name__=="__main__": unittest.main()
