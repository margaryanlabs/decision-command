"""Publish persisted engine evidence without queueing historical work behind LIVE freshness."""
from __future__ import annotations

import asyncio
import json
import time
from typing import Sequence

import asyncpg

from .data_health import publish_data_health
from .live_proof_publisher import publish_live_proof_once
from .live_regime_publisher import publish_live_regime_once
from .replay_memory_publisher import publish_replay_memory_for_symbol


DECISION_MEMORY_INTERVAL_SECONDS = 180.0
DECISION_MEMORY_MIN_SLEEP_SECONDS = 5.0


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


def _decision_memory_sleep_seconds(*, interval_seconds: float, elapsed_seconds: float) -> float:
    """Maintain a start-to-start cadence while guaranteeing a DB-free quiet window."""
    if interval_seconds <= 0:
        raise ValueError("interval_seconds must be positive")
    return max(DECISION_MEMORY_MIN_SLEEP_SECONDS, interval_seconds - max(0.0, elapsed_seconds))


async def decision_memory_burst_worker(
    dsn: str,
    symbols: Sequence[str],
    *,
    interval_seconds: float = DECISION_MEMORY_INTERVAL_SECONDS,
) -> None:
    """Run Decision Memory as a bounded historical burst, then release its DB session.

    Decision Memory is descriptive-only. It must not permanently consume a Supavisor
    session between cycles or compete with the 3-second LIVE projection contract.
    """
    if interval_seconds <= 0:
        raise ValueError("interval_seconds must be positive")
    while True:
        started = time.monotonic()
        written = 0
        try:
            # min_size=0 avoids reserving an idle session. The pool exists only for this
            # historical burst and is closed before the quiet interval begins.
            async with asyncpg.create_pool(
                dsn,
                min_size=0,
                max_size=1,
                command_timeout=30,
                max_inactive_connection_lifetime=15,
                server_settings={"application_name": "veto-decision-memory"},
            ) as pool:
                async with pool.acquire() as conn:
                    for symbol in symbols:
                        if await publish_replay_memory_for_symbol(conn, symbol):
                            written += 1
            elapsed = time.monotonic() - started
            print(json.dumps({
                "pipeline": "decision_memory_replay",
                "state": "LIVE",
                "written": written,
                "latency_ms": round(elapsed * 1000),
                "db_session_released": True,
            }))
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            elapsed = time.monotonic() - started
            print(json.dumps({
                "pipeline": "decision_memory_replay",
                "state": "DEGRADED",
                "error": type(exc).__name__,
                "detail": str(exc),
                "latency_ms": round(elapsed * 1000),
                "db_session_released": True,
            }))
        elapsed = time.monotonic() - started
        await asyncio.sleep(_decision_memory_sleep_seconds(
            interval_seconds=interval_seconds,
            elapsed_seconds=elapsed,
        ))


async def public_projection_worker(dsn: str, symbols: Sequence[str]) -> None:
    # Decision Memory owns a short-lived historical session. It releases that session
    # between bursts so historical comparison can never reserve scarce LIVE capacity.
    memory_task = asyncio.create_task(decision_memory_burst_worker(dsn, symbols))
    try:
        while True:
            try:
                async with asyncpg.create_pool(
                    dsn, min_size=1, max_size=1, command_timeout=10,
                    server_settings={"application_name": "veto-public-live-projections"},
                ) as pool:
                    await public_projection_loop(pool, symbols)
            except asyncio.CancelledError:
                raise
            except Exception as exc:
                print(json.dumps({
                    "pipeline": "public_projections",
                    "state": "UNAVAILABLE",
                    "error": type(exc).__name__,
                    "retry_seconds": 5,
                }))
                await asyncio.sleep(5)
    finally:
        memory_task.cancel()
        await asyncio.gather(memory_task, return_exceptions=True)
