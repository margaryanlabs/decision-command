from __future__ import annotations

import asyncio
import json
from collections import defaultdict
from datetime import datetime, timezone
from typing import Awaitable, Callable

import websockets

from .models import BookTop, LiquidationEvent, TradeEvent

Handler = Callable[[str, object], Awaitable[None]]


def dt(ms: int | float) -> datetime:
    return datetime.fromtimestamp(float(ms) / 1000, tz=timezone.utc)


class PublicMarketCollector:
    def __init__(self, symbols: list[str], handler: Handler):
        self.symbols = [s.upper().removesuffix("USDT") for s in symbols]
        self.handler = handler
        self.books = defaultdict(lambda: {"b": {}, "a": {}})

    async def run_bybit(self):
        url = "wss://stream.bybit.com/v5/public/linear"
        while True:
            try:
                async with websockets.connect(url, ping_interval=20, ping_timeout=20) as ws:
                    topics = []
                    for symbol in self.symbols:
                        market = f"{symbol}USDT"
                        topics += [f"publicTrade.{market}", f"orderbook.50.{market}", f"allLiquidation.{market}"]
                    await ws.send(json.dumps({"op": "subscribe", "args": topics}))
                    async for raw in ws:
                        await self._handle(json.loads(raw))
            except asyncio.CancelledError:
                raise
            except Exception as exc:
                print(f"bybit-collector error: {type(exc).__name__}: {exc}")
                await asyncio.sleep(2)

    async def _handle(self, msg: dict):
        topic = str(msg.get("topic", ""))
        if topic.startswith("publicTrade."):
            for row in msg.get("data", []):
                symbol = str(row["s"]).removesuffix("USDT")
                event = TradeEvent("bybit", symbol, dt(row["T"]), float(row["p"]), float(row["v"]), "buy" if row["S"] == "Buy" else "sell")
                await self.handler("trade", event)
        elif topic.startswith("allLiquidation."):
            for row in msg.get("data", []):
                symbol = str(row["s"]).removesuffix("USDT")
                event = LiquidationEvent("bybit", symbol, dt(row["T"]), float(row["p"]), float(row["v"]), "long" if row["S"] == "Buy" else "short")
                await self.handler("liquidation", event)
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
                await self.handler("book", BookTop("bybit", symbol, dt(msg.get("ts", 0)), bids, asks))
