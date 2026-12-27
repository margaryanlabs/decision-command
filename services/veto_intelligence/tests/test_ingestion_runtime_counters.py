from __future__ import annotations

import unittest
from contextlib import asynccontextmanager
from datetime import datetime, timezone

from veto_intelligence.db import VetoStore
from veto_intelligence.models import TradeEvent


class FakeConnection:
    def __init__(self) -> None:
        self.executed: list[tuple[str, tuple[object, ...]]] = []
        self.executemany_calls: list[tuple[str, list[tuple[object, ...]]]] = []

    @asynccontextmanager
    async def transaction(self):
        yield self

    async def execute(self, query: str, *args: object) -> str:
        self.executed.append((query, args))
        return "INSERT 0 1"

    async def executemany(
        self,
        query: str,
        args: list[tuple[object, ...]],
    ) -> None:
        self.executemany_calls.append((query, args))


class FakePool:
    def __init__(self) -> None:
        self.connection = FakeConnection()

    @asynccontextmanager
    async def acquire(self, *, timeout=None):
        self.last_timeout = timeout
        yield self.connection


class IngestionRuntimeCounterTests(unittest.IsolatedAsyncioTestCase):
    async def test_successful_checkpoint_updates_received_and_persisted_together(self):
        store = VetoStore("postgres://unused")
        pool = FakePool()
        store.pool = pool  # type: ignore[assignment]
        observed = datetime(2026, 9, 26, tzinfo=timezone.utc)

        await store._write_checkpoint("bybit", "BTCUSDT", "trades", observed, 7)

        self.assertEqual(pool.last_timeout, 8)
        self.assertEqual(len(pool.connection.executed), 1)
        query, args = pool.connection.executed[0]
        self.assertIn("ingestion_runtime_counters", query)
        self.assertIn("counter as", query)
        self.assertIn("select 1 from checkpoint cross join counter", query)
        self.assertEqual(args[0:3], ("bybit", "BTCUSDT", "trades"))
        self.assertEqual(args[5], 7)
        self.assertEqual(store._checkpoint_pending, {})

    async def test_failed_raw_batch_records_received_and_rejected(self):
        store = VetoStore("postgres://unused")
        pool = FakePool()
        store.pool = pool  # type: ignore[assignment]
        event = TradeEvent(
            "bybit",
            "BTCUSDT",
            datetime(2026, 9, 26, tzinfo=timezone.utc),
            100.0,
            1.0,
            "buy",
        )

        await store._record_raw_rejections([event], "trades", RuntimeError("insert failed"))

        self.assertEqual(len(pool.connection.executemany_calls), 1)
        query, rows = pool.connection.executemany_calls[0]
        self.assertIn("rejected_events", query)
        self.assertEqual(rows[0][0:4], ("bybit", "BTCUSDT", "trades", 1))
        self.assertIn("RuntimeError: insert failed", rows[0][5])


if __name__ == "__main__":
    unittest.main()
