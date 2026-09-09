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

    async def run_bybit(self):
        trade_topics = [f"publicTrade.{symbol}USDT" for symbol in self.symbols]
        market_topics = [
            topic
            for symbol in self.symbols
            for topic in (f"orderbook.50.{symbol}USDT", f"allLiquidation.{symbol}USDT")
        ]
        await asyncio.gather(
            self._run_stream("trades", trade_topics),
            self._run_stream("market", market_topics),
            self._flush_loop(),
        )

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

    async def _deliver(self, kind: str, payload: object) -> None:
        # Order-book snapshots can trigger raw ClickHouse persistence and downstream
        # scoring. Bound only book concurrency so depth bursts cannot exhaust shared
        # storage/DB capacity; trades and liquidations remain completely ungated.
        if kind != "book":
            await self.handler(kind, payload)
            return
        async with self._book_delivery_slots:
            await self.handler(kind, payload)

    async def _flush_once(self, *, include_books: bool = True):
        trades, self.pending_trades = self.pending_trades, []
        liquidations, self.pending_liquidations = self.pending_liquidations, []
        books = self.pending_books if include_books else {}
        if include_books:
            self.pending_books = {}

        deliveries: list[tuple[str, object, str | None]] = []
        if trades:
            deliveries.append(("trades", trades, None))
        if liquidations:
            deliveries.append(("liquidations", liquidations, None))
        deliveries.extend(("book", book, symbol) for symbol, book in books.items())
        if not deliveries:
            return

        results = await asyncio.gather(
            *(self._deliver(kind, payload) for kind, payload, _ in deliveries),
            return_exceptions=True,
        )
        for (kind, payload, symbol), result in zip(deliveries, results):
            if not isinstance(result, BaseException):
                continue
            print(f"bybit-{kind}-flush error: {type(result).__name__}: {result}")
            if kind == "trades":
                self.pending_trades = (payload + self.pending_trades)[-MAX_PENDING_EVENTS:]
            elif kind == "liquidations":
                self.pending_liquidations = (payload + self.pending_liquidations)[-MAX_PENDING_EVENTS:]
            elif symbol is not None and symbol not in self.pending_books:
                self.pending_books[symbol] = payload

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
