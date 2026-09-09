import asyncio
import unittest
from datetime import datetime, timezone

from veto_intelligence.collector import (
    MAX_CONCURRENT_BOOK_DELIVERIES,
    PublicMarketCollector,
)
from veto_intelligence.models import BookTop, TradeEvent


class RecordingHandler:
    def __init__(self):
        self.calls = []

    async def __call__(self, kind, payload):
        self.calls.append((kind, payload))


class BlockingBookHandler:
    def __init__(self):
        self.calls = []
        self.active_books = 0
        self.max_active_books = 0
        self.book_started = asyncio.Event()
        self.capacity_reached = asyncio.Event()
        self.release_books = asyncio.Event()
        self.trade_delivered = asyncio.Event()

    async def __call__(self, kind, payload):
        self.calls.append((kind, payload))
        if kind == "trades":
            self.trade_delivered.set()
            return
        if kind != "book":
            return
        self.active_books += 1
        self.max_active_books = max(self.max_active_books, self.active_books)
        self.book_started.set()
        if self.active_books >= MAX_CONCURRENT_BOOK_DELIVERIES:
            self.capacity_reached.set()
        try:
            await self.release_books.wait()
        finally:
            self.active_books -= 1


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
        tasks = tuple(collector._book_delivery_tasks)
        if tasks:
            await asyncio.gather(*tasks)

        self.assertEqual(len(handler.calls), 1)
        kind, book = handler.calls[0]
        self.assertEqual(kind, "book")
        self.assertEqual(book.best_bid, 101)
        self.assertEqual(collector.pending_books, {})

    async def test_slow_books_never_block_trade_flush_and_are_globally_bounded(self):
        handler = BlockingBookHandler()
        symbols = ["BTC", "ETH", "SOL", "BNB", "XRP", "LINK"]
        collector = PublicMarketCollector(symbols, handler)
        now = datetime.now(timezone.utc)
        for index, symbol in enumerate(symbols):
            price = 100.0 + index
            collector.pending_books[symbol] = BookTop(
                "bybit", symbol, now, [(price, 2.0)], [(price + 0.1, 3.0)]
            )
        collector.pending_trades.append(
            TradeEvent("bybit", "BTC", now, 100.0, 1.0, "buy")
        )

        await asyncio.wait_for(collector._flush_once(include_books=True), timeout=0.5)
        await asyncio.wait_for(handler.trade_delivered.wait(), timeout=0.5)
        await asyncio.wait_for(handler.capacity_reached.wait(), timeout=0.5)

        self.assertLessEqual(handler.max_active_books, MAX_CONCURRENT_BOOK_DELIVERIES)
        self.assertEqual(collector.pending_trades, [])
        self.assertEqual(len(collector._inflight_book_symbols), len(symbols))

        tasks = tuple(collector._book_delivery_tasks)
        handler.release_books.set()
        await asyncio.gather(*tasks)
        self.assertEqual(collector._inflight_book_symbols, set())

    async def test_inflight_symbol_keeps_only_latest_pending_book(self):
        handler = BlockingBookHandler()
        collector = PublicMarketCollector(["BTC"], handler)
        now = datetime.now(timezone.utc)
        first = BookTop("bybit", "BTC", now, [(100.0, 2.0)], [(100.1, 3.0)])
        second = BookTop("bybit", "BTC", now, [(101.0, 2.0)], [(101.1, 3.0)])
        latest = BookTop("bybit", "BTC", now, [(102.0, 2.0)], [(102.1, 3.0)])

        collector.pending_books["BTC"] = first
        await collector._flush_once(include_books=True)
        await asyncio.wait_for(handler.book_started.wait(), timeout=0.5)

        collector.pending_books["BTC"] = second
        await collector._flush_once(include_books=True)
        collector.pending_books["BTC"] = latest
        await collector._flush_once(include_books=True)

        self.assertEqual(collector.pending_books["BTC"].best_bid, 102.0)
        self.assertEqual(len(collector._inflight_book_symbols), 1)

        tasks = tuple(collector._book_delivery_tasks)
        handler.release_books.set()
        await asyncio.gather(*tasks)
        await collector._flush_once(include_books=True)
        remaining = tuple(collector._book_delivery_tasks)
        if remaining:
            await asyncio.gather(*remaining)

        delivered_books = [payload for kind, payload in handler.calls if kind == "book"]
        self.assertEqual([book.best_bid for book in delivered_books], [100.0, 102.0])


if __name__ == "__main__":
    unittest.main()
