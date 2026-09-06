from __future__ import annotations

import asyncio
import os

import asyncpg

from .instrument_universe import load_runtime_symbols
from .multimodel_worker import run as run_multimodel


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
            maximum=int(os.getenv("VETO_MULTIMODEL_UNIVERSE_MAX", "20")),
        )
    finally:
        await pool.close()
    if not symbols:
        raise RuntimeError("canonical multimodel instrument universe is empty")
    os.environ["VETO_SYMBOLS"] = ",".join(symbols)
    print(f"VETO multimodel universe loaded: {len(symbols)} instruments · {','.join(symbols)}")
    return symbols


async def run() -> None:
    await _configure_runtime_universe()
    await run_multimodel()


def main() -> None:
    asyncio.run(run())


if __name__ == "__main__":
    main()
