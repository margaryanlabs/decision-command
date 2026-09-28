from __future__ import annotations

import asyncio
import os

import asyncpg

from .cross_asset_context import cross_asset_context_worker
from .db import VetoStore
from .instrument_universe import load_runtime_symbols
from .main import run as run_veto
from .massive_xau_market_data import (
    MassiveXauRuntimeConfig,
    load_massive_xau_runtime_config,
    run_massive_xau_if_enabled,
)


def _configure_critical_pool_capacity() -> int:
    # Live score writes are tiny in Postgres (sub-millisecond execution in
    # pg_stat_statements) but were spending seconds queued behind a 3-connection
    # client pool. Supavisor transaction mode safely multiplexes these short
    # transactions, so keep a modestly wider live pool without changing query
    # count or intelligence semantics.
    raw = (os.getenv("VETO_CRITICAL_POOL_MAX_SIZE") or "6").strip()
    try:
        maximum = int(raw)
    except ValueError as exc:
        raise RuntimeError("VETO_CRITICAL_POOL_MAX_SIZE must be an integer") from exc
    if not 3 <= maximum <= 8:
        raise RuntimeError("VETO_CRITICAL_POOL_MAX_SIZE must be between 3 and 8")
    VetoStore.CRITICAL_POOL_MAX_SIZE = maximum
    print(f"VETO critical DB pool capacity: {maximum}")
    return maximum


def _configure_background_pool_capacity() -> int:
    raw = (os.getenv("VETO_BACKGROUND_POOL_MAX_SIZE") or "4").strip()
    try:
        maximum = int(raw)
    except ValueError as exc:
        raise RuntimeError("VETO_BACKGROUND_POOL_MAX_SIZE must be an integer") from exc
    if not 1 <= maximum <= 8:
        raise RuntimeError("VETO_BACKGROUND_POOL_MAX_SIZE must be between 1 and 8")
    VetoStore.BACKGROUND_POOL_MAX_SIZE = maximum
    print(f"VETO background DB pool capacity: {maximum}")
    return maximum


async def _configure_runtime_universe() -> tuple[str, ...]:
    dsn = (os.getenv("VETO_DB_URL") or "").strip()
    if not dsn:
        raise RuntimeError("VETO_DB_URL is required")
    fallback = tuple(
        dict.fromkeys(
            value.strip().upper()
            for value in (os.getenv("VETO_SYMBOLS") or "BTC,ETH,SOL").split(",")
            if value.strip()
        )
    )
    pool = await asyncpg.create_pool(dsn, min_size=1, max_size=1, command_timeout=30)
    try:
        symbols = await load_runtime_symbols(
            pool,
            venue=(os.getenv("VETO_PRIMARY_VENUE") or "bybit").strip(),
            market_type=(os.getenv("VETO_PRIMARY_MARKET_TYPE") or "perpetual").strip(),
            configured_fallback=fallback,
            maximum=int(os.getenv("VETO_UNIVERSE_MAX", "100")),
        )
    finally:
        await pool.close()
    if not symbols:
        raise RuntimeError("canonical production instrument universe is empty")
    os.environ["VETO_SYMBOLS"] = ",".join(symbols)
    print(f"VETO canonical universe loaded: {len(symbols)} instruments · {','.join(symbols)}")
    return symbols


async def _massive_xau_supervisor(config: MassiveXauRuntimeConfig) -> None:
    """Keep retrying lease handoff during rolling deploys.

    Configuration/entitlement validation happens synchronously before this task
    is created. Returning here therefore only means the dedicated collector
    lease was held by another deployment; retry until handoff completes.
    """

    while True:
        await run_massive_xau_if_enabled(config)
        if not config.enabled:
            return
        await asyncio.sleep(2)


async def run() -> None:
    await _configure_runtime_universe()
    _configure_critical_pool_capacity()
    _configure_background_pool_capacity()
    dsn = (os.getenv("VETO_DB_URL") or "").strip()
    raw_store_mode = (os.getenv("VETO_RAW_STORE_MODE") or "none").strip().lower()
    xau_config = load_massive_xau_runtime_config(raw_store_mode=raw_store_mode)

    context_task = asyncio.create_task(cross_asset_context_worker(dsn))
    xau_task = (
        asyncio.create_task(_massive_xau_supervisor(xau_config), name="massive-xau-market-data")
        if xau_config.enabled
        else None
    )
    try:
        await run_veto()
    finally:
        context_task.cancel()
        if xau_task is not None:
            xau_task.cancel()
        await asyncio.gather(
            *([context_task, xau_task] if xau_task is not None else [context_task]),
            return_exceptions=True,
        )


def main() -> None:
    asyncio.run(run())


if __name__ == "__main__":
    main()
