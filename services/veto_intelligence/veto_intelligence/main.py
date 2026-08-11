from __future__ import annotations

import asyncio
import os

from .calibration_runner import calibration_loop
from .collector import PublicMarketCollector
from .db import VetoStore
from .engine import MarketSafetyEngine
from .shadow import evaluate_due_signals
from .validation_runner import validation_loop
from .venue_context import fetch_all


async def context_loop(engine: MarketSafetyEngine, symbols: list[str]):
    while True:
        snapshots = await asyncio.gather(*(fetch_all(symbol) for symbol in symbols))
        await asyncio.gather(*(engine.update_venue_context(symbol, rows) for symbol, rows in zip(symbols, snapshots)))
        await asyncio.sleep(5)


async def shadow_loop(store: VetoStore):
    while True:
        try:
            await evaluate_due_signals(store.dsn, model_version="tactical-v0.1")
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            print(f"shadow-evaluator error: {exc}")
        await asyncio.sleep(5)


async def run():
    symbols = [s.strip().upper() for s in os.getenv("VETO_SYMBOLS", "BTC,ETH,SOL").split(",") if s.strip()]
    store = VetoStore()
    await store.connect()
    engine = MarketSafetyEngine(store)
    collector = PublicMarketCollector(symbols, engine.handle)
    tasks = [
        asyncio.create_task(context_loop(engine, symbols)),
        asyncio.create_task(shadow_loop(store)),
        asyncio.create_task(calibration_loop(store.dsn, model_version="tactical-v0.1", interval_seconds=60)),
        asyncio.create_task(validation_loop(store.dsn, model_version="tactical-v0.1", interval_seconds=180)),
    ]
    try:
        await collector.run_bybit()
    finally:
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)
        await store.close()


def main():
    asyncio.run(run())


if __name__ == "__main__":
    main()
