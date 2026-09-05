"""Publish persisted engine evidence using the canonical worker's existing pool."""
from __future__ import annotations

import asyncio
import json
import time
from typing import Sequence

import asyncpg

from .live_proof_publisher import publish_live_proof_once
from .live_regime_publisher import publish_live_regime_once
from .data_health import publish_data_health


async def public_projection_loop(
    pool: asyncpg.Pool, symbols: Sequence[str], *, interval_seconds: float = 3,
) -> None:
    while True:
        started = time.monotonic()
        try:
            await publish_live_regime_once(pool, symbols)
            await publish_live_proof_once(pool, symbols)
            await publish_data_health(pool, list(symbols))
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            print(json.dumps({
                "pipeline": "public_projections", "state": "DEGRADED",
                "error": type(exc).__name__, "detail": str(exc),
                "latency_ms": round((time.monotonic() - started) * 1000),
                "retry_seconds": interval_seconds,
            }))
        await asyncio.sleep(interval_seconds)


async def public_projection_worker(dsn: str, symbols: Sequence[str]) -> None:
    # Historical calibration performs long query batches. Its single background
    # connection must not queue public freshness behind research work.
    while True:
        try:
            async with asyncpg.create_pool(dsn, min_size=1, max_size=1, command_timeout=10) as pool:
                await public_projection_loop(pool, symbols)
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            print(json.dumps({"pipeline": "public_projections", "state": "UNAVAILABLE",
                              "error": type(exc).__name__, "retry_seconds": 5}))
            await asyncio.sleep(5)
