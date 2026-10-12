import unittest
from datetime import datetime, timezone

from veto_intelligence.runtime_health import (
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

    async def test_latest_market_observation_uses_compact_ingestion_checkpoints(self):
        conn = RecordingConnection()
        since = datetime(2026, 8, 12, tzinfo=timezone.utc)

        await fetch_latest_observed_market_ts(conn, since=since)

        self.assertIn("from veto.ingestion_checkpoints", conn.query)
        self.assertIn("where venue='bybit'", conn.query)
        self.assertIn("feed in ('trades','orderbook')", conn.query)
        self.assertIn("and received_at >= $1", conn.query)
        self.assertIn("max(least(observed_at, received_at))", conn.query)
        # Delayed ACKs and unrelated auxiliary feeds cannot make the primary
        # trading engine claim a new source observation.
        self.assertNotIn("select max(received_at)", conn.query)
        self.assertNotIn("veto.market_events", conn.query)
        self.assertNotIn("veto.orderbook_snapshots", conn.query)
        self.assertEqual(conn.args, (since,))

    async def test_primary_market_health_filters_unrelated_ingestion_providers(self):
        conn = RecordingConnection()
        await fetch_latest_observed_market_ts(conn)
        self.assertIn("venue='bybit'", conn.query)
        self.assertIn("feed in ('trades','orderbook')", conn.query)
        self.assertIn("max(least(observed_at, received_at))", conn.query)
        self.assertEqual(conn.args, ())

    async def test_latest_signal_observation_uses_compact_public_projection(self):
        conn = RecordingConnection()

        await fetch_latest_signal_ts(conn)

        self.assertIn("public.veto_trade_admission_latest", conn.query)
        self.assertNotIn("veto.signal_observations", conn.query)
        self.assertNotIn("count(", conn.query.lower())

if __name__ == "__main__":
    unittest.main()
