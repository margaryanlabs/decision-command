from __future__ import annotations

import asyncio
import os

from .collector import PublicMarketCollector
from .db import VetoStore
from .engine import MarketSafetyEngine
from .venue_context import fetch_all


async def context_loop(engine: MarketSafetyEngine, symbols: list[str]):
    while True:
        snapshots = await asyncio.gather(*(fetch_all(symbol) for symbol in symbols))
        await asyncio.gather(*(engine.update_venue_context(symbol, rows) for symbol, rows in zip(symbols, snapshots)))
        await asyncio.sleep(5)


async def run():
    symbols = [s.strip().upper() for s in os.getenv("VETO_SYMBOLS", "BTC,ETH,SOL").split(",") if s.strip()]
    store = VetoStore()
    await store.connect()
    engine = MarketSafetyEngine(store)
    collector = PublicMarketCollector(symbols, engine.handle)
    context_task = asyncio.create_task(context_loop(engine, symbols))
    try:
        await collector.run_bybit()
    finally:
        context_task.cancel()
        await store.close()


def main():
    asyncio.run(run())


if __name__ == "__main__":
    main()
