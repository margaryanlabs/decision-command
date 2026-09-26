import asyncio
import json
import unittest
from datetime import datetime, timezone

from veto_intelligence.market_storage import (
    ClickHouseMarketSink,
    NullMarketSink,
    build_raw_market_sink,
)
from veto_intelligence.models import BookTop, TradeEvent


class FakeResponse:
    def raise_for_status(self):
        return None


class RecordingClient:
    def __init__(self):
        self.calls = []

    async def post(self, endpoint, **kwargs):
        self.calls.append((endpoint, kwargs))
        return FakeResponse()


class RawMarketStorageTests(unittest.IsolatedAsyncioTestCase):
    async def test_none_mode_is_an_explicit_noop(self):
        sink = build_raw_market_sink("none")
        self.assertIsInstance(sink, NullMarketSink)
        await sink.connect()
        await sink.write_trades([])
        await sink.close()

    async def test_clickhouse_trade_payload_is_json_each_row(self):
        sink = ClickHouseMarketSink("https://clickhouse.example", "veto", "runtime", "secret")
        client = RecordingClient()
        sink.client = client  # type: ignore[assignment]
        event = TradeEvent(
            "bybit",
            "BTC",
            datetime(2026, 8, 14, 12, 0, tzinfo=timezone.utc),
            100_000,
            0.25,
            "buy",
        )

        await sink.write_trades([event])

        self.assertEqual(len(client.calls), 1)
        _, request = client.calls[0]
        self.assertIn("INSERT INTO raw_trades FORMAT JSONEachRow", request["params"]["query"])
        row = json.loads(request["content"].decode("utf-8"))
        self.assertEqual(row["symbol"], "BTC")
        self.assertEqual(row["notional_usd"], 25_000)
        self.assertEqual(row["side"], "buy")
        self.assertEqual(row["event_ts"], "2026-08-14 12:00:00.000")
        self.assertRegex(row["received_ts"], r"^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\.\d{3}$")

    async def test_derived_intelligence_calls_share_one_durable_batch(self):
        sink = ClickHouseMarketSink("https://clickhouse.example", "veto", "runtime", "secret")
        client = RecordingClient()
        sink.client = client  # type: ignore[assignment]
        now = datetime(2026, 8, 14, 12, 0, tzinfo=timezone.utc)

        await asyncio.gather(*(
            sink.write_feature_snapshot(
                symbol,
                now,
                {
                    "mid": price,
                    "data_quality_score": 95.0,
                    "market_integrity_score": 92.0,
                },
                ["bybit", "okx"],
                "1s",
            )
            for symbol, price in (
                ("BTC", 100_000.0),
                ("ETH", 4_000.0),
                ("SOL", 200.0),
                ("AAVE", 300.0),
            )
        ))

        self.assertEqual(len(client.calls), 1)
        _, request = client.calls[0]
        self.assertIn(
            "INSERT INTO feature_snapshots FORMAT JSONEachRow",
            request["params"]["query"],
        )
        self.assertNotIn("async_insert", request["params"])
        payload = [
            json.loads(row)
            for row in request["content"].decode("utf-8").splitlines()
        ]
        self.assertEqual(
            {row["symbol"] for row in payload},
            {"BTC", "ETH", "SOL", "AAVE"},
        )

    async def test_raw_trade_insert_keeps_existing_synchronous_contract(self):
        sink = ClickHouseMarketSink("https://clickhouse.example", "veto", "runtime", "secret")
        client = RecordingClient()
        sink.client = client  # type: ignore[assignment]
        event = TradeEvent(
            "bybit",
            "BTC",
            datetime(2026, 8, 14, 12, 0, tzinfo=timezone.utc),
            100_000,
            0.1,
            "buy",
        )
        await sink.write_trades([event])
        _, request = client.calls[0]
        self.assertNotIn("async_insert", request["params"])
        self.assertNotIn("wait_for_async_insert", request["params"])

    async def test_clickhouse_orderbook_batch_uses_one_insert(self):
        sink = ClickHouseMarketSink("https://clickhouse.example", "veto", "runtime", "secret")
        client = RecordingClient()
        sink.client = client  # type: ignore[assignment]
        now = datetime(2026, 8, 14, 12, 0, tzinfo=timezone.utc)
        rows = [
            (
                BookTop("bybit", "BTC", now, [(100.0, 2.0)], [(100.1, 3.0)]),
                {
                    "bid_depth_usd_10bps": 200.0,
                    "ask_depth_usd_10bps": 300.3,
                    "depth_imbalance": -0.2,
                    "spread_bps": 10.0,
                    "microprice": 100.05,
                },
            ),
            (
                BookTop("bybit", "ETH", now, [(200.0, 2.0)], [(200.2, 3.0)]),
                {
                    "bid_depth_usd_10bps": 400.0,
                    "ask_depth_usd_10bps": 600.6,
                    "depth_imbalance": -0.2,
                    "spread_bps": 10.0,
                    "microprice": 200.1,
                },
            ),
        ]

        await sink.write_books(rows)

        self.assertEqual(len(client.calls), 1)
        _, request = client.calls[0]
        self.assertIn("INSERT INTO raw_orderbooks FORMAT JSONEachRow", request["params"]["query"])
        payload = request["content"].decode("utf-8").splitlines()
        self.assertEqual(len(payload), 2)
        self.assertEqual([json.loads(row)["symbol"] for row in payload], ["BTC", "ETH"])

    def test_clickhouse_database_identifier_is_validated(self):
        with self.assertRaises(ValueError):
            ClickHouseMarketSink("https://clickhouse.example", "bad-name;drop", "runtime", "")

    def test_unknown_mode_is_rejected(self):
        with self.assertRaises(ValueError):
            build_raw_market_sink("postgres")


if __name__ == "__main__":
    unittest.main()
