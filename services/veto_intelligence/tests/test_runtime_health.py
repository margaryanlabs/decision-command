import unittest
from datetime import datetime, timezone

from veto_intelligence.runtime_health import (
    acquire_worker_lease,
    fetch_latest_observed_market_ts,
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

    async def test_latest_market_observation_uses_independent_feed_timestamps(self):
        conn = RecordingConnection()
        since = datetime(2026, 8, 12, tzinfo=timezone.utc)

        await fetch_latest_observed_market_ts(conn, since=since)

        self.assertIn("from veto.market_events", conn.query)
        self.assertIn("from veto.orderbook_snapshots", conn.query)
        self.assertIn("from veto.feature_snapshots", conn.query)
        self.assertGreaterEqual(conn.query.count("where received_ts >= $1"), 2)
        self.assertIn("where event_ts >= $1", conn.query)
        self.assertNotIn("received_at", conn.query)
        self.assertEqual(conn.args, (since,))

if __name__ == "__main__":
    unittest.main()
