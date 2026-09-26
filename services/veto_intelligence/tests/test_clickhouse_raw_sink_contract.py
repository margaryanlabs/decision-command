from __future__ import annotations

import unittest
from unittest.mock import AsyncMock

from veto_intelligence.market_storage import ClickHouseMarketSink


class _Response:
    def raise_for_status(self) -> None:
        return None


class ClickHouseRawSinkContractTests(unittest.IsolatedAsyncioTestCase):
    async def test_raw_tables_keep_a_durable_direct_insert_boundary(self):
        sink = ClickHouseMarketSink(
            "https://clickhouse.example.test",
            "veto",
            "user",
            "password",
        )
        sink.client = AsyncMock()
        sink.client.post.return_value = _Response()

        await sink._insert("raw_trades", [{"symbol": "BTC", "price": 1.0}])

        sink.client.post.assert_awaited_once()
        _, kwargs = sink.client.post.await_args
        self.assertEqual(kwargs["params"]["query"], "INSERT INTO raw_trades FORMAT JSONEachRow")
        self.assertIn(b'"symbol":"BTC"', kwargs["content"])

    async def test_raw_sink_exposes_insert_router_after_derived_batching(self):
        sink = ClickHouseMarketSink(
            "https://clickhouse.example.test",
            "veto",
            "user",
            "password",
        )
        self.assertTrue(callable(getattr(sink, "_insert", None)))


if __name__ == "__main__":
    unittest.main()
