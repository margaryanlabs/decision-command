"""Publish persisted engine evidence using the canonical worker's existing pool."""
from __future__ import annotations

import asyncio
import json
import time
from typing import Sequence

import asyncpg

from .live_proof_publisher import publish_live_proof_once
from .live_regime_publisher import publish_live_regime_once


async def public_projection_loop(
    pool: asyncpg.Pool, symbols: Sequence[str], *, interval_seconds: float = 3,
) -> None:
    while True:
        started = time.monotonic()
        try:
            await publish_live_regime_once(pool, symbols)
            await publish_live_proof_once(pool, symbols)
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
