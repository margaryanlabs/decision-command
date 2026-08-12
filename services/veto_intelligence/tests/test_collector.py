import unittest
from datetime import datetime, timezone

from veto_intelligence.collector import PublicMarketCollector


class RecordingHandler:
    def __init__(self):
        self.calls = []

    async def __call__(self, kind, payload):
        self.calls.append((kind, payload))


class CollectorBatchingTests(unittest.IsolatedAsyncioTestCase):
    async def test_trade_messages_are_buffered_then_flushed_as_one_batch(self):
        handler = RecordingHandler()
        collector = PublicMarketCollector(["BTC"], handler)
        await collector._handle({
            "topic": "publicTrade.BTCUSDT",
            "data": [
                {"T": 1_786_530_000_000, "s": "BTCUSDT", "S": "Buy", "p": "100", "v": "2"},
                {"T": 1_786_530_000_001, "s": "BTCUSDT", "S": "Sell", "p": "101", "v": "3"},
            ],
        })

        self.assertEqual(handler.calls, [])
        self.assertEqual(len(collector.pending_trades), 2)

        await collector._flush_once(include_books=False)

        self.assertEqual(len(handler.calls), 1)
        kind, events = handler.calls[0]
        self.assertEqual(kind, "trades")
        self.assertEqual([event.side for event in events], ["buy", "sell"])
        self.assertEqual(collector.pending_trades, [])

    async def test_orderbook_updates_are_coalesced_to_latest_snapshot(self):
        handler = RecordingHandler()
        collector = PublicMarketCollector(["BTC"], handler)
        for price in (100, 101):
            await collector._handle({
                "topic": "orderbook.50.BTCUSDT",
                "type": "snapshot",
                "ts": int(datetime.now(timezone.utc).timestamp() * 1000),
                "data": {
                    "s": "BTCUSDT",
                    "b": [[str(price), "2"]],
                    "a": [[str(price + 1), "3"]],
                },
            })

        self.assertEqual(handler.calls, [])
        self.assertEqual(len(collector.pending_books), 1)

        await collector._flush_once(include_books=True)

        self.assertEqual(len(handler.calls), 1)
        kind, book = handler.calls[0]
        self.assertEqual(kind, "book")
        self.assertEqual(book.best_bid, 101)
        self.assertEqual(collector.pending_books, {})


if __name__ == "__main__":
    unittest.main()
