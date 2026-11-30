import asyncio
import unittest
from datetime import datetime, timezone

import json
from unittest.mock import patch

import veto_intelligence.collector as collector_module
from veto_intelligence.collector import PublicMarketCollector
from veto_intelligence.models import BookTop, TradeEvent


class RecordingHandler:
    def __init__(self):
        self.calls = []

    async def __call__(self, kind, payload):
        self.calls.append((kind, payload))


class BlockingBookBatchHandler:
    def __init__(self):
        self.calls = []
        self.book_started = asyncio.Event()
        self.release_books = asyncio.Event()
        self.trade_delivered = asyncio.Event()

    async def __call__(self, kind, payload):
        self.calls.append((kind, payload))
        if kind == "trades":
            self.trade_delivered.set()
            return
        if kind != "books":
            return
        self.book_started.set()
        await self.release_books.wait()


class StreamTopicFreshnessTests(unittest.TestCase):
    def test_partial_active_market_socket_does_not_mask_stale_book_symbols(self):
        from veto_intelligence.collector import stale_book_topics
        # BTC keeps the shared socket busy, but ETH and XRP silently stop.
        last = {"orderbook.50.BTCUSDT": 1000.0,
                "orderbook.50.ETHUSDT": 700.0,
                "orderbook.50.XRPUSDT": 800.0}
        self.assertEqual(
            stale_book_topics(last, 1020.0, max_idle=180.0),
            ("orderbook.50.ETHUSDT", "orderbook.50.XRPUSDT"),
        )

    def test_no_early_reconnect_when_all_subscribed_books_are_fresh(self):
        from veto_intelligence.collector import stale_book_topics
        last = {"orderbook.50.BTCUSDT": 998.0,
                "orderbook.50.ETHUSDT": 999.0}
        self.assertEqual(stale_book_topics(last, 1000.0, max_idle=180.0), ())

    def test_frozen_threshold_does_not_promote_trade_admission(self):
        from veto_intelligence.collector import stale_book_topics
        self.assertEqual(stale_book_topics({"orderbook.50.BTCUSDT": 0.0}, 180.0, 180.0),
                         ("orderbook.50.BTCUSDT",))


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
        task = collector._book_batch_task
        if task is not None:
            await task

        self.assertEqual(len(handler.calls), 1)
        kind, books = handler.calls[0]
        self.assertEqual(kind, "books")
        self.assertEqual(len(books), 1)
        self.assertEqual(books[0].best_bid, 101)
        self.assertEqual(collector.pending_books, {})

    async def test_slow_book_batch_never_blocks_trade_flush(self):
        handler = BlockingBookBatchHandler()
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
        await asyncio.wait_for(handler.book_started.wait(), timeout=0.5)

        self.assertEqual(collector.pending_trades, [])
        self.assertIsNotNone(collector._book_batch_task)
        book_calls = [payload for kind, payload in handler.calls if kind == "books"]
        self.assertEqual(len(book_calls), 1)
        self.assertEqual(len(book_calls[0]), len(symbols))

        task = collector._book_batch_task
        handler.release_books.set()
        if task is not None:
            await task
        self.assertIsNone(collector._book_batch_task)

    async def test_inflight_symbol_keeps_only_latest_pending_book(self):
        handler = BlockingBookBatchHandler()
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
        first_task = collector._book_batch_task
        self.assertIsNotNone(first_task)

        handler.release_books.set()
        if first_task is not None:
            await first_task
        await collector._flush_once(include_books=True)
        second_task = collector._book_batch_task
        if second_task is not None:
            await second_task

        delivered_batches = [payload for kind, payload in handler.calls if kind == "books"]
        delivered_books = [book for batch in delivered_batches for book in batch]
        self.assertEqual([book.best_bid for book in delivered_books], [100.0, 102.0])






class CollectorTelemetryTests(unittest.IsolatedAsyncioTestCase):
    async def test_acked_events_only_increase_after_successful_persistence(self):
        seen = []
        async def good(kind, payload):
            seen.append((kind, len(payload)))
        collector = PublicMarketCollector(["BTC"], good)
        now = datetime.now(timezone.utc)
        collector.pending_trades.extend([
            TradeEvent("bybit", "BTC", now, 100.0, 1.0, "buy"),
            TradeEvent("bybit", "BTC", now, 101.0, 1.0, "sell"),
        ])
        self.assertEqual(collector._ack_events["trades"], 0)
        await collector._flush_once(include_books=False)
        self.assertEqual(seen, [("trades", 2)])
        self.assertEqual(collector._ack_events["trades"], 2)
        self.assertEqual(collector._ack_events["books"], 0)

    async def test_queue_eviction_is_counted_not_silently_lost(self):
        collector = PublicMarketCollector(["BTC"], RecordingHandler())
        with patch.object(collector_module, "MAX_PENDING_EVENTS", 2):
            await collector._handle({
                "topic": "publicTrade.BTCUSDT",
                "data": [
                    {"T": 1_786_530_000_000+i, "s": "BTCUSDT",
                     "S": "Buy", "p": str(100+i), "v": "1"}
                    for i in range(3)
                ],
            })
        self.assertEqual(len(collector.pending_trades), 2)
        self.assertEqual(collector._dropped_events["trades"], 1)
        self.assertEqual([e.price for e in collector.pending_trades], [101.0, 102.0])


class CollectorPersistenceBackpressureTests(unittest.IsolatedAsyncioTestCase):
    async def test_failing_trade_batch_is_buffered_and_retry_does_not_storm(self):
        attempts = []

        async def flaky(kind, payload):
            attempts.append((kind, [item.price for item in payload]))
            if len(attempts) == 1:
                raise TimeoutError("pool saturated")

        collector = PublicMarketCollector(["BTC"], flaky)
        now = datetime.now(timezone.utc)
        collector.pending_trades.append(
            TradeEvent("bybit", "BTC", now, 100.0, 1.0, "buy")
        )
        await collector._flush_once(include_books=False)
        self.assertEqual(collector._trade_failures, 1)
        self.assertEqual(len(collector.pending_trades), 1)
        retry_after = collector._trade_retry_after
        self.assertGreater(retry_after, asyncio.get_running_loop().time())
        # A new message is preserved during the cooldown.
        collector.pending_trades.append(
            TradeEvent("bybit", "BTC", now, 101.0, 1.0, "sell")
        )
        await collector._flush_once(include_books=False)
        self.assertEqual(len(attempts), 1)
        self.assertEqual(len(collector.pending_trades), 2)
        collector._trade_retry_after = 0.0
        await collector._flush_once(include_books=False)
        self.assertEqual(len(attempts), 2)
        self.assertEqual(attempts[1][1], [100.0, 101.0])
        self.assertEqual(collector.pending_trades, [])
        self.assertEqual(collector._trade_failures, 0)

    async def test_hung_book_writer_times_out_and_retains_latest_snapshot(self):
        blocked = asyncio.Event()
        calls = 0

        async def slow(kind, payload):
            nonlocal calls
            calls += 1
            if calls == 1:
                await blocked.wait()

        collector = PublicMarketCollector(["BTC"], slow)
        now = datetime.now(timezone.utc)
        first = BookTop("bybit", "BTC", now, [(100.0, 1.0)], [(101.0, 1.0)])
        newest = BookTop("bybit", "BTC", now, [(102.0, 1.0)], [(103.0, 1.0)])
        collector.pending_books["BTC"] = first
        with patch.object(collector_module, "BOOK_FLUSH_DELIVERY_TIMEOUT_SECONDS", 0.02):
            await collector._flush_once(include_books=True)
            self.assertIsNotNone(collector._book_batch_task)
            # A newer book remains authoritative while the previous batch fails.
            collector.pending_books["BTC"] = newest
            await asyncio.wait_for(collector._book_batch_task, timeout=0.5)
            self.assertEqual(collector._book_failures, 1)
            self.assertEqual(collector.pending_books["BTC"].best_bid, 102.0)
            await collector._flush_once(include_books=True)
            self.assertEqual(calls, 1)
            collector._book_retry_after = 0.0
            await collector._flush_once(include_books=True)
            if collector._book_batch_task is not None:
                await asyncio.wait_for(collector._book_batch_task, timeout=0.5)
            self.assertEqual(calls, 2)
            self.assertEqual(collector._book_failures, 0)


class CollectorDeniedProviderTests(unittest.IsolatedAsyncioTestCase):
    async def test_http_403_uses_restricted_backoff_not_fast_retry(self):
        class Forbidden(Exception):
            status_code = 403

        delays = []

        def denied(*args, **kwargs):
            raise Forbidden("403")

        async def stop_after_first_delay(seconds):
            delays.append(seconds)
            raise asyncio.CancelledError

        collector = PublicMarketCollector(["BTC"], RecordingHandler())
        with (
            patch.object(collector_module.websockets, "connect", side_effect=denied),
            patch.object(collector_module.asyncio, "sleep", side_effect=stop_after_first_delay),
        ):
            with self.assertRaises(asyncio.CancelledError):
                await collector._run_stream("trades", ["publicTrade.BTCUSDT"])
        self.assertEqual(delays, [collector_module.RESTRICTED_STREAM_BACKOFF_SECONDS])


class FakeSubscriptionSocket:
    """A live TCP websocket with acks/pongs but no useful market payload."""

    def __init__(self, *, reject=False):
        self.reject = reject
        self.received = 0

    async def __aenter__(self):
        return self

    async def __aexit__(self, exc_type, exc, traceback):
        return False

    async def send(self, packet):
        assert json.loads(packet)["op"] == "subscribe"

    async def recv(self):
        self.received += 1
        if self.received == 1:
            return json.dumps({
                "op": "subscribe", "success": not self.reject,
            })
        # This stalls despite an active connection; an ordinary
        # websockets ping/pong will not unblock a missing market topic.
        await asyncio.Event().wait()


class CollectorStreamWatchdogTests(unittest.IsolatedAsyncioTestCase):
    async def _assert_reconnects(self, *, reject=False):
        attempts = 0
        reconnected = asyncio.Event()

        def fake_connect(url, **kwargs):
            nonlocal attempts
            self.assertIn("bybit.com", url)
            self.assertEqual(kwargs["ping_interval"], 20)
            attempts += 1
            if attempts > 2:
                # Safety stop: a swallowed cancellation must fail, not spin for minutes.
                raise asyncio.CancelledError
            if attempts == 2:
                reconnected.set()
            return FakeSubscriptionSocket(reject=reject)

        collector = PublicMarketCollector(["BTC"], RecordingHandler())
        with patch.object(collector_module.websockets, "connect", side_effect=fake_connect), \
             patch.object(collector_module, "MARKET_PAYLOAD_IDLE_SECONDS", 0.03), \
             patch.object(collector_module, "STREAM_RECONNECT_BACKOFF_SECONDS", 0.005):
            task = asyncio.create_task(collector._run_stream(
                "trades", ["publicTrade.BTCUSDT"]
            ))
            try:
                await asyncio.wait_for(reconnected.wait(), timeout=1.5)
                self.assertGreaterEqual(attempts, 2)
            finally:
                task.cancel()
                done, _ = await asyncio.wait({task}, timeout=0.75)
                self.assertIn(task, done, 'stream did not stop after external cancellation')
                self.assertTrue(task.cancelled())
                self.assertEqual(attempts, 2, 'stream reconnected after cancellation')

    async def test_idle_accepted_market_subscription_reconnects(self):
        await self._assert_reconnects(reject=False)

    async def test_rejected_subscription_reconnects_instead_of_silently_waiting(self):
        await self._assert_reconnects(reject=True)


if __name__ == "__main__":
    unittest.main()
