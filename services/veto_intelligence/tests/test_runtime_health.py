import unittest
from datetime import datetime, timezone

from veto_intelligence.runtime_health import (
    PRIMARY_MARKET_SOURCE_MAX_AGE_SECONDS,
    acquire_worker_lease,
    fetch_latest_observed_market_ts,
    fetch_latest_signal_ts,
    release_worker_lease,
)


class RecordingConnection:
    def __init__(self):
        self.query = ""
        self.args = ()

    async def fetchval(self, query, *args):
        self.query = query
        self.args = args
        return None


class RuntimeLeaseTests(unittest.IsolatedAsyncioTestCase):
    def test_multi_asset_source_tolerance_exceeds_sparse_ten_second_trades(self):
        # An event-driven illiquid primary trade feed may naturally pause
        # longer than the 10s health heartbeat without stopping the worker.
        # Per-asset decision expiry/risk gates are still independent.
        self.assertEqual(PRIMARY_MARKET_SOURCE_MAX_AGE_SECONDS, 30)

    async def test_acquire_requires_worker_id(self):
        with self.assertRaises(ValueError):
            await acquire_worker_lease("postgres://unused","",45)

    async def test_lease_ttl_is_bounded(self):
        with self.assertRaises(ValueError):
            await acquire_worker_lease("postgres://unused","worker-a",5)
        with self.assertRaises(ValueError):
            await acquire_worker_lease("postgres://unused","worker-a",301)

    async def test_release_requires_worker_id(self):
        with self.assertRaises(ValueError):
            await release_worker_lease("postgres://unused","")

    async def test_latest_market_observation_requires_all_primary_source_feeds(self):
        conn = RecordingConnection()
        since = datetime(2026, 8, 12, tzinfo=timezone.utc)
        await fetch_latest_observed_market_ts(
            conn, symbols=["BTC", "ETH", "SOL"], since=since,
        )
        self.assertIn("left join veto.ingestion_checkpoints", conn.query)
        self.assertIn("left join veto.ingestion_checkpoints", conn.query)
        self.assertIn("c.feed in ('trades', 'orderbook')", conn.query)
        self.assertIn("count(*) = count(trade_at)", conn.query)
        self.assertIn("count(*) = count(book_at)", conn.query)
        self.assertIn("min(least(trade_at, book_at))", conn.query)
        self.assertIn("c.observed_at <= now() + interval '5 seconds'", conn.query)
        self.assertIn("c.observed_at <= c.received_at + interval '5 seconds'", conn.query)
        self.assertIn("c.received_at >= $3", conn.query)
        self.assertNotIn("select max(received_at)", conn.query)
        self.assertNotIn("veto.market_events", conn.query)
        self.assertEqual(conn.args, (["BTC", "ETH", "SOL"], "bybit", since))

    async def test_empty_universe_does_not_make_market_ready(self):
        conn = RecordingConnection()
        result = await fetch_latest_observed_market_ts(conn, symbols=[])
        self.assertIsNone(result)
        self.assertFalse(conn.query)

    async def test_duplicates_in_configured_universe_are_not_double_counted(self):
        conn = RecordingConnection()
        await fetch_latest_observed_market_ts(
            conn, symbols=["btc", "BTC", "eth"], venue="bybit",
        )
        self.assertEqual(conn.args, (["BTC", "ETH"], "bybit", None))

    async def test_latest_signal_observation_uses_compact_public_projection(self):
        conn = RecordingConnection()

        await fetch_latest_signal_ts(conn)

        self.assertIn("public.veto_trade_admission_latest", conn.query)
        self.assertNotIn("veto.signal_observations", conn.query)
        self.assertNotIn("count(", conn.query.lower())

if __name__ == "__main__":
    unittest.main()
