"""Publish persisted engine evidence without queueing LIVE health behind slower projections."""
from __future__ import annotations

import asyncio
import json
import time
from typing import Sequence

import asyncpg

from .data_health import publish_data_health
from .pipeline_incidents import pipeline_incident_loop
from .db import _transaction_pool_dsn
from .decision_memory_reservoir import decision_memory_reservoir_worker
from .live_proof_publisher import publish_live_proof_once
from .live_regime_publisher import publish_live_regime_once
from .reservoir_memory_publisher import publish_reservoir_memory_for_symbol


DECISION_MEMORY_INTERVAL_SECONDS = 180.0
DECISION_MEMORY_MIN_SLEEP_SECONDS = 5.0
DECISION_MEMORY_STARTUP_DELAY_SECONDS = 60.0
DECISION_MEMORY_MAX_BURST_SECONDS = 60.0
PUBLIC_HEALTH_INTERVAL_SECONDS = 3.0
PUBLIC_PROJECTION_INTERVAL_SECONDS = 12.0
PUBLIC_PROJECTION_STARTUP_DELAY_SECONDS = 20.0
PUBLIC_LOOP_MIN_SLEEP_SECONDS = 1.0
PUBLIC_FAILURE_MIN_SLEEP_SECONDS = 3.0
PUBLIC_FAILURE_MAX_SLEEP_SECONDS = 60.0
HEALTH_PROJECTION_DEADLINE_SECONDS = 15.0
DESCRIPTIVE_LANE_DEADLINE_SECONDS = 40.0


def _loop_sleep_seconds(*, interval_seconds: float, elapsed_seconds: float) -> float:
    """Maintain a bounded start-to-start cadence without a busy retry loop."""
    if interval_seconds <= 0:
        raise ValueError("interval_seconds must be positive")
    return max(min(PUBLIC_LOOP_MIN_SLEEP_SECONDS, interval_seconds), interval_seconds - max(0.0, elapsed_seconds))


def _failed_projection_sleep_seconds(*, interval_seconds: float, failures: int) -> float:
    """Quiet window after a failed DB call; never hammer an overloaded DB.

    A successful cycle immediately restores its normal cadence. No source
    statuses or synthetic evidence are altered while backing off.
    """
    if interval_seconds <= 0:
        raise ValueError("interval_seconds must be positive")
    if failures < 1:
        raise ValueError("failures must be positive")
    return min(
        PUBLIC_FAILURE_MAX_SLEEP_SECONDS,
        max(PUBLIC_FAILURE_MIN_SLEEP_SECONDS, interval_seconds * (2 ** min(failures, 6))),
    )


async def _bounded_projection(awaitable, *, deadline_seconds: float):
    """Bound both connection pool admission and SQL; no indefinite read stalls.

    Cancels the current PostgreSQL operation on timeout, leaving persisted
    evidence unchanged and allowing the existing failure backoff to run.
    """
    if deadline_seconds <= 0:
        raise ValueError("deadline_seconds must be positive")
    async with asyncio.timeout(deadline_seconds):
        return await awaitable


async def data_health_projection_loop(
    pool: asyncpg.Pool,
    symbols: Sequence[str],
    *,
    interval_seconds: float = PUBLIC_HEALTH_INTERVAL_SECONDS,
) -> None:
    """Publish the operator health surface independently of descriptive research work."""
    consecutive_failures = 0
    while True:
        started = time.monotonic()
        failed = False
        try:
            await _bounded_projection(
                publish_data_health(pool, list(symbols)),
                deadline_seconds=HEALTH_PROJECTION_DEADLINE_SECONDS,
            )
            consecutive_failures = 0
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            failed = True
            consecutive_failures += 1
            print(json.dumps({
                "pipeline": "data_health_projection",
                "state": "DEGRADED",
                "error": type(exc).__name__,
                "detail": str(exc),
                "latency_ms": round((time.monotonic() - started) * 1000),
                "retry_seconds": _failed_projection_sleep_seconds(interval_seconds=interval_seconds, failures=consecutive_failures),
            }))
        elapsed = time.monotonic() - started
        delay = (_failed_projection_sleep_seconds(
            interval_seconds=interval_seconds,
            failures=consecutive_failures,
        ) if failed else _loop_sleep_seconds(
            interval_seconds=interval_seconds,
            elapsed_seconds=elapsed,
        ))
        await asyncio.sleep(delay)


async def public_projection_loop(
    pool: asyncpg.Pool,
    symbols: Sequence[str],
    *,
    interval_seconds: float = PUBLIC_PROJECTION_INTERVAL_SECONDS,
) -> None:
    """Project regime/proof evidence without owning the fast health cadence."""
    consecutive_failures = 0
    while True:
        started = time.monotonic()
        failed = False
        # Regime and proof are independent read-only/public projection lanes.
        # A failure in one must not starve the other, and partial errors must
        # trigger the same bounded backpressure as total failures.
        for lane, publish in (
            ("regime", publish_live_regime_once),
            ("proof", publish_live_proof_once),
        ):
            try:
                await _bounded_projection(
                    publish(pool, symbols),
                    deadline_seconds=DESCRIPTIVE_LANE_DEADLINE_SECONDS,
                )
            except asyncio.CancelledError:
                raise
            except Exception as exc:
                failed = True
                print(json.dumps({
                    "pipeline": "public_projections", "lane": lane,
                    "state": "DEGRADED", "error": type(exc).__name__,
                    "detail": str(exc),
                    "latency_ms": round((time.monotonic() - started) * 1000),
                }))
        consecutive_failures = consecutive_failures + 1 if failed else 0
        elapsed = time.monotonic() - started
        delay = (_failed_projection_sleep_seconds(
            interval_seconds=interval_seconds,
            failures=consecutive_failures,
        ) if failed else _loop_sleep_seconds(
            interval_seconds=interval_seconds,
            elapsed_seconds=elapsed,
        ))
        await asyncio.sleep(delay)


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
    startup_delay_seconds: float = DECISION_MEMORY_STARTUP_DELAY_SECONDS,
    max_burst_seconds: float = DECISION_MEMORY_MAX_BURST_SECONDS,
) -> None:
    """Run bounded reservoir-backed Decision Memory and release its DB session.

    Historical path measurement is performed separately by the one-session reservoir
    materializer. The live publisher only reads pre-measured states, scores similarity and
    writes public-safe descriptive snapshots, so it no longer scans feature/replay history.
    """
    if interval_seconds <= 0:
        raise ValueError("interval_seconds must be positive")
    if startup_delay_seconds < 0:
        raise ValueError("startup_delay_seconds must be non-negative")
    if max_burst_seconds <= 0:
        raise ValueError("max_burst_seconds must be positive")
    if startup_delay_seconds:
        await asyncio.sleep(startup_delay_seconds)
    runtime_dsn, transaction_pooler = _transaction_pool_dsn(dsn)
    while True:
        started = time.monotonic()
        written = 0
        try:
            async with asyncio.timeout(max_burst_seconds):
                async with asyncpg.create_pool(
                    runtime_dsn,
                    min_size=0,
                    max_size=1,
                    command_timeout=30,
                    statement_cache_size=0 if transaction_pooler else 100,
                    max_inactive_connection_lifetime=15,
                    server_settings={"application_name": "veto-decision-memory"},
                ) as pool:
                    async with pool.acquire() as conn:
                        for symbol in symbols:
                            if await publish_reservoir_memory_for_symbol(conn, symbol):
                                written += 1
            elapsed = time.monotonic() - started
            print(json.dumps({
                "pipeline": "decision_memory_replay",
                "state": "LIVE",
                "written": written,
                "latency_ms": round(elapsed * 1000),
                "db_session_released": True,
                "source": "outcome_reservoir_v3",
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
                "source": "outcome_reservoir_v3",
            }))
        elapsed = time.monotonic() - started
        await asyncio.sleep(_decision_memory_sleep_seconds(
            interval_seconds=interval_seconds,
            elapsed_seconds=elapsed,
        ))


async def public_projection_worker(
    dsn: str,
    symbols: Sequence[str],
    *,
    worker_id: str = "veto-intelligence-primary",
    startup_delay_seconds: float = PUBLIC_PROJECTION_STARTUP_DELAY_SECONDS,
) -> None:
    if startup_delay_seconds < 0:
        raise ValueError("startup_delay_seconds must be non-negative")
    runtime_dsn, transaction_pooler = _transaction_pool_dsn(dsn)
    memory_task = asyncio.create_task(
        decision_memory_burst_worker(runtime_dsn, symbols),
        name="decision-memory-publisher",
    )
    reservoir_task = asyncio.create_task(
        decision_memory_reservoir_worker(runtime_dsn, symbols),
        name="decision-memory-reservoir",
    )
    try:
        if startup_delay_seconds:
            await asyncio.sleep(startup_delay_seconds)
        while True:
            try:
                # Keep two logical lanes for LIVE health vs descriptive projections,
                # but reserve zero sessions until the worker actually starts after
                # rolling-deploy handoff.
                async with asyncpg.create_pool(
                    runtime_dsn,
                    min_size=0,
                    max_size=2,
                    command_timeout=10,
                    statement_cache_size=0 if transaction_pooler else 100,
                    max_inactive_connection_lifetime=30,
                    server_settings={"application_name": "veto-public-live-projections"},
                ) as pool:
                    health_task = asyncio.create_task(data_health_projection_loop(pool, symbols))
                    descriptive_task = asyncio.create_task(public_projection_loop(pool, symbols))
                    incident_task = asyncio.create_task(
                        pipeline_incident_loop(pool, symbols, worker_id), name="veto-pipeline-incidents"
                    )
                    try:
                        await asyncio.gather(health_task, descriptive_task, incident_task)
                    finally:
                        health_task.cancel()
                        descriptive_task.cancel()
                        incident_task.cancel()
                        await asyncio.gather(health_task, descriptive_task, incident_task, return_exceptions=True)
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
        reservoir_task.cancel()
        await asyncio.gather(memory_task, reservoir_task, return_exceptions=True)
