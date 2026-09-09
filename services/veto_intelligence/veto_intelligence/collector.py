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
MAX_CONCURRENT_BOOK_DELIVERIES = 3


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
        self._book_delivery_slots = asyncio.Semaphore(MAX_CONCURRENT_BOOK_DELIVERIES)
        self._book_delivery_tasks: set[asyncio.Task[None]] = set()
        self._inflight_book_symbols: set[str] = set()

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
        tasks = tuple(self._book_delivery_tasks)
        for task in tasks:
            task.cancel()
        if tasks:
            await asyncio.gather(*tasks, return_exceptions=True)
        self._book_delivery_tasks.clear()
        self._inflight_book_symbols.clear()

    async def _run_stream(self, name: str, topics: list[str]):
        url = "wss://stream.bybit.com/v5/public/linear"
        while True:
            try:
                async with websockets.connect(url, ping_interval=20, ping_timeout=20) as ws:
                    await ws.send(json.dumps({"op": "subscribe", "args": topics}))
                    async for raw in ws:
                        await self._handle(json.loads(raw))
            except asyncio.CancelledError:
                raise
            except Exception as exc:
                print(f"bybit-{name}-stream error: {type(exc).__name__}: {exc}")
                await asyncio.sleep(2)

    async def _flush_loop(self):
        next_book_flush = asyncio.get_running_loop().time()
        while True:
            await asyncio.sleep(FLUSH_INTERVAL_SECONDS)
            now = asyncio.get_running_loop().time()
            include_books = now >= next_book_flush
            if include_books:
                next_book_flush = now + BOOK_FLUSH_INTERVAL_SECONDS
            await self._flush_once(include_books=include_books)

    def _schedule_book_delivery(self, symbol: str, book: BookTop) -> None:
        # Never queue more than one delivery per symbol. If a prior snapshot is still
        # being persisted/scored, retain only the newest coalesced snapshot for the
        # next flush rather than growing an unbounded depth backlog.
        if symbol in self._inflight_book_symbols:
            self.pending_books.setdefault(symbol, book)
            return
        self._inflight_book_symbols.add(symbol)
        task = asyncio.create_task(
            self._deliver_book(symbol, book),
            name=f"bybit-book-{symbol}",
        )
        self._book_delivery_tasks.add(task)
        task.add_done_callback(self._book_delivery_tasks.discard)

    async def _deliver_book(self, symbol: str, book: BookTop) -> None:
        try:
            # Bound only depth work. Trade/liquidation persistence never enters this
            # semaphore and therefore keeps the 250ms flush cadence under DB pressure.
            async with self._book_delivery_slots:
                await self.handler("book", book)
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            print(f"bybit-book-flush error: {type(exc).__name__}: {exc}")
            # Preserve a newer snapshot that may already have arrived. Requeue the
            # failed snapshot only when there is no fresher one waiting.
            self.pending_books.setdefault(symbol, book)
        finally:
            self._inflight_book_symbols.discard(symbol)

    async def _flush_once(self, *, include_books: bool = True):
        trades, self.pending_trades = self.pending_trades, []
        liquidations, self.pending_liquidations = self.pending_liquidations, []
        books = self.pending_books if include_books else {}
        if include_books:
            self.pending_books = {}

        if include_books:
            for symbol, book in books.items():
                self._schedule_book_delivery(symbol, book)

        deliveries: list[tuple[str, object]] = []
        if trades:
            deliveries.append(("trades", trades))
        if liquidations:
            deliveries.append(("liquidations", liquidations))
        if not deliveries:
            return

        results = await asyncio.gather(
            *(self.handler(kind, payload) for kind, payload in deliveries),
            return_exceptions=True,
        )
        for (kind, payload), result in zip(deliveries, results):
            if not isinstance(result, BaseException):
                continue
            print(f"bybit-{kind}-flush error: {type(result).__name__}: {result}")
            if kind == "trades":
                self.pending_trades = (payload + self.pending_trades)[-MAX_PENDING_EVENTS:]
            elif kind == "liquidations":
                self.pending_liquidations = (payload + self.pending_liquidations)[-MAX_PENDING_EVENTS:]

    async def _handle(self, msg: dict):
        topic = str(msg.get("topic", ""))
        if topic.startswith("publicTrade."):
            for row in msg.get("data", []):
                symbol = str(row["s"]).removesuffix("USDT")
                event = TradeEvent("bybit", symbol, dt(row["T"]), float(row["p"]), float(row["v"]), "buy" if row["S"] == "Buy" else "sell")
                self.pending_trades.append(event)
            if len(self.pending_trades) > MAX_PENDING_EVENTS:
                self.pending_trades = self.pending_trades[-MAX_PENDING_EVENTS:]
        elif topic.startswith("allLiquidation."):
            for row in msg.get("data", []):
                symbol = str(row["s"]).removesuffix("USDT")
                event = LiquidationEvent("bybit", symbol, dt(row["T"]), float(row["p"]), float(row["v"]), "long" if row["S"] == "Buy" else "short")
                self.pending_liquidations.append(event)
            if len(self.pending_liquidations) > MAX_PENDING_EVENTS:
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
