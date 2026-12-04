from __future__ import annotations

import asyncio
import json
from collections import defaultdict
from datetime import datetime, timezone
from typing import Awaitable, Callable

import websockets

from .models import BookTop, LiquidationEvent, TradeEvent

Handler = Callable[[str, object], Awaitable[None]]
FLUSH_INTERVAL_SECONDS = 0.25
BOOK_FLUSH_INTERVAL_SECONDS = 1.0
MAX_PENDING_EVENTS = 50_000
# A websocket can answer transport pings while failing to publish any market
# payload (stale subscription, broken venue stream, stuck market channel).
# Ten actively traded symbols should never be silent for a whole minute.
MARKET_PAYLOAD_IDLE_SECONDS = 60.0
# A healthy socket may deliver books for only 7/10 subscriptions forever.
# Detect silent individual order-book topics, not just global socket traffic.
MARKET_BOOK_TOPIC_IDLE_SECONDS = 180.0
STREAM_RECONNECT_BACKOFF_SECONDS = 2.0
RESTRICTED_STREAM_BACKOFF_SECONDS = 60.0
# Bound writes independently from WebSocket receive. Back off when the hot
# Postgres acknowledgement lane is overloaded instead of retrying every 250ms.
FLUSH_DELIVERY_TIMEOUT_SECONDS = 20.0
# A complete book delivery includes a ClickHouse write plus up to ten serialized
# bounded per-asset checkpoints. Give that batch more time than a trade flush.
BOOK_FLUSH_DELIVERY_TIMEOUT_SECONDS = 60.0
FLUSH_FAILURE_MIN_BACKOFF_SECONDS = 2.0
FLUSH_FAILURE_MAX_BACKOFF_SECONDS = 60.0
INGESTION_TELEMETRY_INTERVAL_SECONDS = 60.0


def stale_book_topics(
    last_seen: dict[str, float],
    now: float,
    max_idle: float = MARKET_BOOK_TOPIC_IDLE_SECONDS,
) -> tuple[str, ...]:
    """A stream-wide heartbeat cannot certify every subscribed symbol."""
    return tuple(sorted(topic for topic, seen_at in last_seen.items()
                        if now - seen_at >= max_idle))


def _flush_backoff(failures: int) -> float:
    return min(
        FLUSH_FAILURE_MAX_BACKOFF_SECONDS,
        FLUSH_FAILURE_MIN_BACKOFF_SECONDS * (2 ** min(max(failures - 1, 0), 5)),
    )


def _restricted_http_status(exc: Exception) -> int | None:
    response = getattr(exc, "response", None)
    status = getattr(response, "status_code", None)
    if status is None:
        status = getattr(exc, "status_code", None)
    return status if isinstance(status, int) else None




def dt(ms: int | float) -> datetime:
    return datetime.fromtimestamp(float(ms) / 1000, tz=timezone.utc)


class PublicMarketCollector:
    def __init__(self, symbols: list[str], handler: Handler):
        self.symbols = [s.upper().removesuffix("USDT") for s in symbols]
        self.handler = handler
        self.books = defaultdict(lambda: {"b": {}, "a": {}})
        self.pending_trades: list[TradeEvent] = []
        self.pending_liquidations: list[LiquidationEvent] = []
        self.pending_books: dict[str, BookTop] = {}
        self._book_batch_task: asyncio.Task[None] | None = None
        self._trade_failures = 0
        self._trade_retry_after = 0.0
        self._book_failures = 0
        self._book_retry_after = 0.0
        # In-process counters distinguish a working websocket from successful
        # durable ACKs. Never use these to grant execution authority.
        self._source_packets = {"trades": 0, "market": 0}
        self._ack_events = {"trades": 0, "liquidations": 0, "books": 0}
        self._dropped_events = {"trades": 0, "liquidations": 0}

    async def run_bybit(self):
        trade_topics = [f"publicTrade.{symbol}USDT" for symbol in self.symbols]
        market_topics = [
            topic
            for symbol in self.symbols
            for topic in (f"orderbook.50.{symbol}USDT", f"allLiquidation.{symbol}USDT")
        ]
        try:
            await asyncio.gather(
                self._run_stream("trades", trade_topics),
                self._run_stream("market", market_topics),
                self._flush_loop(),
            )
        finally:
            await self.close()

    async def close(self) -> None:
        task = self._book_batch_task
        if task is not None and not task.done():
            task.cancel()
            await asyncio.gather(task, return_exceptions=True)
        self._book_batch_task = None

    async def _run_stream(self, name: str, topics: list[str]):
        url = "wss://stream.bybit.com/v5/public/linear"
        while True:
            try:
                async with websockets.connect(
                    url, ping_interval=20, ping_timeout=20, open_timeout=20
                ) as ws:
                    await ws.send(json.dumps({"op": "subscribe", "args": topics}))
                    # Transport-level ping/pong does not guarantee the Bybit
                    # subscription is still delivering useful market packets.
                    loop = asyncio.get_running_loop()
                    latest_market_payload = loop.time()
                    subscribed = frozenset(topics)
                    book_topic_seen = {
                        topic: loop.time() for topic in topics
                        if topic.startswith("orderbook.")
                    }
                    while True:
                        remaining = MARKET_PAYLOAD_IDLE_SECONDS - (
                            loop.time() - latest_market_payload
                        )
                        if remaining <= 0:
                            raise TimeoutError(
                                f"bybit-{name} stream has no subscribed market payload "
                                f"for {MARKET_PAYLOAD_IDLE_SECONDS:.0f}s"
                            )
                        try:
                            # Timeout only this receive; an external task cancellation must propagate.
                            # asyncio.timeout avoids the wait_for cancellation/completion race.
                            async with asyncio.timeout(remaining):
                                raw = await ws.recv()
                        except asyncio.TimeoutError as exc:
                            raise TimeoutError(
                                f"bybit-{name} stream market data idle "
                                f"for {MARKET_PAYLOAD_IDLE_SECONDS:.0f}s"
                            ) from exc
                        packet = json.loads(raw)
                        if not isinstance(packet, dict):
                            continue
                        if packet.get("op") == "subscribe" and packet.get("success") is False:
                            raise RuntimeError(f"bybit-{name} subscription rejected")
                        topic = packet.get("topic")
                        if isinstance(topic, str) and topic in subscribed:
                            await self._handle(packet)
                            latest_market_payload = loop.time()
                            self._source_packets[name] += 1
                            if topic in book_topic_seen:
                                book_topic_seen[topic] = loop.time()
                        # On a busy market socket, global payload timeout never
                        # sees stalled symbols. Force a bounded reconnect so
                        # the full subscribed universe can recover independently.
                        stale = stale_book_topics(book_topic_seen, loop.time())
                        if stale:
                            raise TimeoutError(
                                "bybit-market per-symbol book silence; reconnecting "
                                + ",".join(stale)
                            )
            except asyncio.CancelledError:
                raise
            except Exception as exc:
                status = _restricted_http_status(exc)
                if status in (403, 451):
                    # Access restrictions are not transient feed gaps.
                    # Never hammer or bypass a denied venue.
                    print(f"bybit-{name}-stream restricted HTTP {status}; retry delayed")
                    await asyncio.sleep(RESTRICTED_STREAM_BACKOFF_SECONDS)
                else:
                    print(f"bybit-{name}-stream error: {type(exc).__name__}: {exc}")
                    await asyncio.sleep(STREAM_RECONNECT_BACKOFF_SECONDS)

    async def _flush_loop(self):
        loop = asyncio.get_running_loop()
        next_book_flush = loop.time()
        next_telemetry = loop.time() + INGESTION_TELEMETRY_INTERVAL_SECONDS
        while True:
            await asyncio.sleep(FLUSH_INTERVAL_SECONDS)
            now = asyncio.get_running_loop().time()
            include_books = now >= next_book_flush
            if include_books:
                next_book_flush = now + BOOK_FLUSH_INTERVAL_SECONDS
            await self._flush_once(include_books=include_books)
            if loop.time() >= next_telemetry:
                # This emits even if the source is silent or persistence stops.
                # A green heartbeat can never obscure a missing market stream.
                print(
                    "veto-primary-ingestion telemetry "
                    f"source_packets={self._source_packets} "
                    f"acknowledged_events={self._ack_events} "
                    f"pending_trades={len(self.pending_trades)} "
                    f"pending_liquidations={len(self.pending_liquidations)} "
                    f"pending_books={len(self.pending_books)} "
                    f"delivery_failures=trades:{self._trade_failures},books:{self._book_failures} "
                    f"dropped_events={self._dropped_events}"
                )
                next_telemetry = loop.time() + INGESTION_TELEMETRY_INTERVAL_SECONDS

    def _schedule_book_batch_delivery(
        self,
        books: dict[str, BookTop],
    ) -> None:
        if not books:
            return
        current = self._book_batch_task
        if current is not None and not current.done():
            # _flush_once never removes pending_books while a batch is in flight,
            # so this is a defensive guard rather than a lossy queue.
            for symbol, book in books.items():
                self.pending_books.setdefault(symbol, book)
            return

        async def deliver() -> None:
            try:
                # The handler persists the full coalesced universe snapshot with
                # one ClickHouse insert. Trades/liquidations are on a separate
                # flush path and never wait for this task.
                await asyncio.wait_for(
                    self.handler("books", list(books.values())),
                    timeout=BOOK_FLUSH_DELIVERY_TIMEOUT_SECONDS,
                )
                self._book_failures = 0
                self._book_retry_after = 0.0
                self._ack_events["books"] += len(books)
            except asyncio.CancelledError:
                raise
            except Exception as exc:
                self._book_failures += 1
                self._book_retry_after = (
                    asyncio.get_running_loop().time() + _flush_backoff(self._book_failures)
                )
                print(
                    f"bybit-books-flush error: {type(exc).__name__}: {exc}; "
                    f"retry_backoff={_flush_backoff(self._book_failures):.0f}s"
                )
                # Preserve any newer snapshot that arrived during the failed batch.
                for symbol, book in books.items():
                    self.pending_books.setdefault(symbol, book)
            finally:
                if self._book_batch_task is asyncio.current_task():
                    self._book_batch_task = None

        self._book_batch_task = asyncio.create_task(
            deliver(),
            name="bybit-books-batch",
        )


    async def _flush_once(self, *, include_books: bool = True):
        now = asyncio.get_running_loop().time()
        # Preserve buffered market events during DB contention and avoid a
        # 250ms retry storm. WebSocket receiving remains independent.
        if now >= self._trade_retry_after:
            trades, self.pending_trades = self.pending_trades, []
            liquidations, self.pending_liquidations = self.pending_liquidations, []
        else:
            trades, liquidations = [], []

        if include_books and self.pending_books and now >= self._book_retry_after:
            current = self._book_batch_task
            if current is None or current.done():
                books, self.pending_books = self.pending_books, {}
                self._schedule_book_batch_delivery(books)

        deliveries: list[tuple[str, object]] = []
        if trades:
            deliveries.append(("trades", trades))
        if liquidations:
            deliveries.append(("liquidations", liquidations))
        if not deliveries:
            return

        results = await asyncio.gather(
            *(
                asyncio.wait_for(
                    self.handler(kind, payload), timeout=FLUSH_DELIVERY_TIMEOUT_SECONDS
                )
                for kind, payload in deliveries
            ),
            return_exceptions=True,
        )
        failed = False
        for (kind, payload), result in zip(deliveries, results):
            if not isinstance(result, BaseException):
                self._ack_events[kind] += len(payload)
                continue
            if isinstance(result, asyncio.CancelledError):
                raise result
            failed = True
            print(f"bybit-{kind}-flush error: {type(result).__name__}: {result}")
            if kind == "trades":
                self.pending_trades = (payload + self.pending_trades)[-MAX_PENDING_EVENTS:]
            elif kind == "liquidations":
                self.pending_liquidations = (payload + self.pending_liquidations)[-MAX_PENDING_EVENTS:]
        if failed:
            self._trade_failures += 1
            self._trade_retry_after = (
                asyncio.get_running_loop().time() + _flush_backoff(self._trade_failures)
            )
        else:
            self._trade_failures = 0
            self._trade_retry_after = 0.0

    async def _handle(self, msg: dict):
        topic = str(msg.get("topic", ""))
        if topic.startswith("publicTrade."):
            for row in msg.get("data", []):
                symbol = str(row["s"]).removesuffix("USDT")
                event = TradeEvent("bybit", symbol, dt(row["T"]), float(row["p"]), float(row["v"]), "buy" if row["S"] == "Buy" else "sell")
                self.pending_trades.append(event)
            if len(self.pending_trades) > MAX_PENDING_EVENTS:
                dropped = len(self.pending_trades) - MAX_PENDING_EVENTS
                self._dropped_events["trades"] += dropped
                print(f"veto-primary-ingestion DATA_LOSS trades_evicted={dropped}")
                self.pending_trades = self.pending_trades[-MAX_PENDING_EVENTS:]
        elif topic.startswith("allLiquidation."):
            for row in msg.get("data", []):
                symbol = str(row["s"]).removesuffix("USDT")
                event = LiquidationEvent("bybit", symbol, dt(row["T"]), float(row["p"]), float(row["v"]), "long" if row["S"] == "Buy" else "short")
                self.pending_liquidations.append(event)
            if len(self.pending_liquidations) > MAX_PENDING_EVENTS:
                dropped = len(self.pending_liquidations) - MAX_PENDING_EVENTS
                self._dropped_events["liquidations"] += dropped
                print(f"veto-primary-ingestion DATA_LOSS liquidations_evicted={dropped}")
                self.pending_liquidations = self.pending_liquidations[-MAX_PENDING_EVENTS:]
        elif topic.startswith("orderbook."):
            data = msg.get("data", {})
            symbol = str(data.get("s", "")).removesuffix("USDT")
            book = self.books[symbol]
            if msg.get("type") == "snapshot":
                book["b"].clear(); book["a"].clear()
            for key in ("b", "a"):
                for p_raw, q_raw in data.get(key, []):
                    p, q = float(p_raw), float(q_raw)
                    if q == 0: book[key].pop(p, None)
                    else: book[key][p] = q
            bids = sorted(book["b"].items(), reverse=True)[:50]
            asks = sorted(book["a"].items())[:50]
            if bids and asks:
                self.pending_books[symbol] = BookTop("bybit", symbol, dt(msg.get("ts", 0)), bids, asks)
