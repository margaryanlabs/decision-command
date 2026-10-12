"""Regression checks for ordered, bounded ingestion acknowledgements.

No network, secrets, live exchange or database is used.
"""
from __future__ import annotations

import asyncio
import unittest
from datetime import datetime, timezone

from veto_intelligence.db import VetoStore


class FakeTransaction:
    async def __aenter__(self):
        return self

    async def __aexit__(self, exc_type, exc, tb):
        return False


class FakeConnection:
    def __init__(self):
        self.calls: list[tuple] = []

    def transaction(self):
        return FakeTransaction()

    async def execute(self, statement, *args):
        self.calls.append(args)
        await asyncio.sleep(0.02)


class FakeAcquisition:
    def __init__(self, pool):
        self.pool = pool

    async def __aenter__(self):
        self.pool.active += 1
        self.pool.maximum_active = max(self.pool.maximum_active, self.pool.active)
        return self.pool.conn

    async def __aexit__(self, exc_type, exc, tb):
        self.pool.active -= 1
        return False


class FakePool:
    def __init__(self):
        self.conn = FakeConnection()
        self.active = 0
        self.maximum_active = 0
        self.timeouts: list[float] = []

    def acquire(self, *, timeout=None):
        self.timeouts.append(timeout)
        return FakeAcquisition(self)


class FailingPool:
    def acquire(self, *, timeout=None):
        assert timeout is not None and timeout <= 8
        raise TimeoutError("pool checkout unavailable")


class CheckpointSerialTests(unittest.IsolatedAsyncioTestCase):
    async def test_overlapping_same_feed_never_double_commits_pending_delta(self):
        store = VetoStore(raw_sink=None)
        pool = FakePool()
        store.pool = pool
        ts = datetime.now(timezone.utc)
        await asyncio.gather(
            store._write_checkpoint("bybit", "BTC", "trades", ts, 2),
            store._write_checkpoint("bybit", "BTC", "trades", ts, 3),
        )
        self.assertEqual(pool.maximum_active, 1)
        self.assertEqual(len(pool.conn.calls), 1)
        self.assertEqual(pool.conn.calls[0][5], 2)
        # Pending events after a throttled acknowledgement remain for next ACK.
        self.assertEqual(store._checkpoint_pending[("bybit", "BTC", "trades")][0], 3)
        self.assertTrue(all(t == 8 for t in pool.timeouts))

    async def test_pool_failure_keeps_count_for_next_success(self):
        store = VetoStore(raw_sink=None)
        store.pool = FailingPool()
        ts = datetime.now(timezone.utc)
        with self.assertRaises(TimeoutError):
            await store._write_checkpoint("bybit", "BTC", "trades", ts, 2)
        self.assertEqual(store._checkpoint_pending[("bybit", "BTC", "trades")][0], 2)
        pool = FakePool()
        store.pool = pool
        await store._write_checkpoint("bybit", "BTC", "trades", ts, 3)
        self.assertEqual(pool.conn.calls[0][5], 5)
        self.assertNotIn(("bybit", "BTC", "trades"), store._checkpoint_pending)


if __name__ == "__main__":
    unittest.main()
