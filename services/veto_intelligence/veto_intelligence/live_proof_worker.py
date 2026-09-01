from __future__ import annotations

import asyncio
import os

import asyncpg

from .health_server import HealthState, serve_health
from .live_proof_publisher import publish_live_proof_once
from .live_regime_publisher import publish_live_regime_once

REQUIRED_TABLES = (
    "public.veto_trade_admission_latest",
    "public.veto_market_safety_latest",
    "public.veto_market_state_latest",
    "public.veto_live_decision_history",
    "public.veto_live_watch_events",
    "public.veto_live_monitoring_status",
    "public.veto_live_regime_latest",
    "veto.regime_snapshots",
    "veto.regime_stability_assessments",
)


def _positive_int(name: str, default: int, *, minimum: int, maximum: int) -> int:
    raw = (os.getenv(name) or str(default)).strip()
    try:
        value = int(raw)
    except ValueError as exc:
        raise RuntimeError(f"{name} must be an integer") from exc
    if not minimum <= value <= maximum:
        raise RuntimeError(f"{name} must be within {minimum}..{maximum}")
    return value


def _symbols() -> tuple[str, ...]:
    raw = os.getenv("VETO_LIVE_SYMBOLS", "BTC")
    values = tuple(dict.fromkeys(value.strip().upper() for value in raw.split(",") if value.strip()))
    if not values:
        raise RuntimeError("VETO_LIVE_SYMBOLS must contain at least one symbol")
    return values


async def _preflight(pool: asyncpg.Pool) -> None:
    async with pool.acquire() as conn:
        missing = [name for name in REQUIRED_TABLES if not await conn.fetchval("select to_regclass($1)", name)]
    if missing:
        raise RuntimeError(f"V195 LIVE proof dependencies missing: {', '.join(missing)}")


async def run() -> None:
    dsn = (os.getenv("VETO_DB_URL") or "").strip()
    if not dsn:
        raise RuntimeError("VETO_DB_URL is required")
    symbols = _symbols()
    interval_seconds = _positive_int("VETO_LIVE_PROOF_INTERVAL_SECONDS", 3, minimum=1, maximum=60)
    health_host = (os.getenv("VETO_HEALTH_HOST") or "0.0.0.0").strip()
    health_port = _positive_int("VETO_HEALTH_PORT", 8080, minimum=1024, maximum=65535)

    state = HealthState()
    health_task = asyncio.create_task(serve_health(state, health_host, health_port))
    pool: asyncpg.Pool | None = None
    try:
        pool = await asyncpg.create_pool(dsn, min_size=1, max_size=2, command_timeout=30)
        await _preflight(pool)
        state.mark_ready(f"VETO LIVE proof publisher ready · {','.join(symbols)}")
        print(
            "VETO LIVE publisher enabled: canonical Admission + canonical regime -> public proof; "
            "no decision/regime-override/risk/execution authority"
        )
        while True:
            await publish_live_regime_once(pool, symbols)
            await publish_live_proof_once(pool, symbols)
            await asyncio.sleep(interval_seconds)
    finally:
        state.mark_not_ready("live proof publisher stopping")
        if pool is not None:
            await pool.close()
        health_task.cancel()
        await asyncio.gather(health_task, return_exceptions=True)


def main() -> None:
    asyncio.run(run())


if __name__ == "__main__":
    main()
