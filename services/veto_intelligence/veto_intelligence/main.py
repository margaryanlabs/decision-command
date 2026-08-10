from __future__ import annotations

import asyncio
import os

from .collector import PublicMarketCollector
from .db import VetoStore
from .engine import MarketSafetyEngine


async def run():
    symbols = [s.strip().upper() for s in os.getenv("VETO_SYMBOLS", "BTC,ETH,SOL").split(",") if s.strip()]
    store = VetoStore()
    await store.connect()
    engine = MarketSafetyEngine(store)
    collector = PublicMarketCollector(symbols, engine.handle)
    try:
        await collector.run_bybit()
    finally:
        await store.close()


def main():
    asyncio.run(run())


if __name__ == "__main__":
    main()
