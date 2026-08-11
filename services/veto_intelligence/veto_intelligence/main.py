from __future__ import annotations

import asyncio
import os

from .calibration_runner import calibration_loop
from .champion_runner import champion_loop
from .collector import PublicMarketCollector
from .db import VetoStore
from .engine import MarketSafetyEngine
from .model_specs import CHALLENGERS, CHAMPION
from .research_runner import research_factory_loop
from .shadow import evaluate_due_signals
from .validation_runner import validation_loop
from .venue_context import fetch_all

MODELS=(CHAMPION.version,*(spec.version for spec in CHALLENGERS))

async def context_loop(engine: MarketSafetyEngine, symbols: list[str]):
    while True:
        snapshots = await asyncio.gather(*(fetch_all(symbol) for symbol in symbols))
        await asyncio.gather(*(engine.update_venue_context(symbol, rows) for symbol, rows in zip(symbols, snapshots)))
        await asyncio.sleep(5)


async def shadow_loop(store: VetoStore):
    while True:
        try:
            await asyncio.gather(*(evaluate_due_signals(store.dsn, model_version=version) for version in MODELS))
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
        asyncio.create_task(champion_loop(store.dsn, interval_seconds=180)),
        asyncio.create_task(research_factory_loop(store.dsn, interval_seconds=900)),
    ]
    for version in MODELS:
        tasks.extend([
            asyncio.create_task(calibration_loop(store.dsn, model_version=version, interval_seconds=60)),
            asyncio.create_task(validation_loop(store.dsn, model_version=version, interval_seconds=180)),
        ])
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
