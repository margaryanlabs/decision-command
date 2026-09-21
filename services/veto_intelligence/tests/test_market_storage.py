import json
import unittest
from datetime import datetime, timezone

from veto_intelligence.market_storage import (
    ClickHouseMarketSink,
    NullMarketSink,
    build_raw_market_sink,
)
from veto_intelligence.models import TradeEvent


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

    def test_clickhouse_database_identifier_is_validated(self):
        with self.assertRaises(ValueError):
            ClickHouseMarketSink("https://clickhouse.example", "bad-name;drop", "runtime", "")

    def test_unknown_mode_is_rejected(self):
        with self.assertRaises(ValueError):
            build_raw_market_sink("postgres")


if __name__ == "__main__":
    unittest.main()
