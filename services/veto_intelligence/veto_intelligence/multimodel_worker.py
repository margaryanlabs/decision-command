from __future__ import annotations

import asyncio
import os

import asyncpg

from .external_provider_registry import load_external_provider_registry
from .health_server import HealthState, serve_health
from .multimodel_input_loader import KronosMultimodelInputLoader
from .multimodel_runtime import multimodel_runtime_loop

REQUIRED_TABLES = (
    "veto.multimodel_evidence",
    "veto.multimodel_disagreement_assessments",
    "veto.adversarial_council_assessments",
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
    raw = os.getenv("VETO_SYMBOLS", "BTC,ETH,SOL")
    rows = tuple(dict.fromkeys(value.strip().upper() for value in raw.split(",") if value.strip()))
    if not rows:
        raise RuntimeError("VETO_SYMBOLS must contain at least one symbol")
    return rows


async def _preflight(pool: asyncpg.Pool) -> None:
    registry = load_external_provider_registry()
    kronos = next(row for row in registry if row.provider == "KRONOS")
    if not kronos.enabled:
        raise RuntimeError("VETO_KRONOS_ENABLED must be true for the multimodel worker")
    if not (kronos.endpoint or "").strip():
        raise RuntimeError("VETO_KRONOS_ENDPOINT is required for the multimodel worker")

    async with pool.acquire() as conn:
        missing = [name for name in REQUIRED_TABLES if not await conn.fetchval("select to_regclass($1)", name)]
        if missing:
            raise RuntimeError(f"V191 database migration is missing: {', '.join(missing)}")
        if not await conn.fetchval("select to_regclass('public.veto_trade_admission_latest')"):
            raise RuntimeError("canonical VETO trade-admission projection is unavailable")


async def run() -> None:
    dsn = (os.getenv("VETO_DB_URL") or "").strip()
    if not dsn:
        raise RuntimeError("VETO_DB_URL is required")
    symbols = _symbols()
    interval_seconds = _positive_int(
        "VETO_MULTIMODEL_INTERVAL_SECONDS",
        30,
        minimum=5,
        maximum=3600,
    )
    fast_interval_seconds = _positive_int(
        "VETO_MULTIMODEL_FAST_INTERVAL_SECONDS",
        15,
        minimum=5,
        maximum=300,
    )
    fingpt_interval_seconds = _positive_int(
        "VETO_FINGPT_REFRESH_SECONDS",
        60,
        minimum=30,
        maximum=3600,
    )
    interval_minutes = _positive_int(
        "VETO_KRONOS_INTERVAL_MINUTES",
        5,
        minimum=1,
        maximum=720,
    )
    lookback = _positive_int("VETO_KRONOS_LOOKBACK", 400, minimum=64, maximum=1000)
    pred_len = _positive_int("VETO_KRONOS_PRED_LEN", 12, minimum=1, maximum=96)
    sample_count = _positive_int("VETO_KRONOS_SAMPLE_COUNT", 4, minimum=1, maximum=12)
    fingpt_max_documents = _positive_int(
        "VETO_FINGPT_MAX_DOCUMENTS",
        8,
        minimum=1,
        maximum=20,
    )
    health_host = (os.getenv("VETO_HEALTH_HOST") or "0.0.0.0").strip()
    health_port = _positive_int("VETO_HEALTH_PORT", 8080, minimum=1024, maximum=65535)

    registry = load_external_provider_registry()
    fingpt = next(row for row in registry if row.provider == "FINGPT")
    fingpt_ready = bool(fingpt.enabled and (fingpt.endpoint or "").strip() and (fingpt.model_id or "").strip())

    state = HealthState()
    health_task = asyncio.create_task(serve_health(state, health_host, health_port))
    pool: asyncpg.Pool | None = None
    try:
        pool = await asyncpg.create_pool(dsn, min_size=1, max_size=2, command_timeout=30)
        await _preflight(pool)
        loader = KronosMultimodelInputLoader(
            pool,
            symbols,
            interval_minutes=interval_minutes,
            lookback=lookback,
            pred_len=pred_len,
            sample_count=sample_count,
            fingpt_max_documents=fingpt_max_documents,
        )
        provider_summary = "VETO_CORE+KRONOS+FINGPT" if fingpt_ready else "VETO_CORE+KRONOS"
        state.mark_ready(
            f"{provider_summary} multimodel research ready · {','.join(symbols)} · "
            f"Core={fast_interval_seconds}s · FinGPT={fingpt_interval_seconds}s · "
            f"Kronos={interval_minutes}m candles"
        )
        print(
            f"VETO multimodel worker enabled: {provider_summary} evidence; "
            "no external provider has decision/risk/execution authority"
        )
        if fingpt.enabled and not fingpt_ready:
            print(
                "FinGPT requested but not configured: "
                "VETO_FINGPT_ENDPOINT and VETO_FINGPT_MODEL_ID are required"
            )
        await asyncio.gather(
            multimodel_runtime_loop(
                pool,
                loader.load_core_rows,
                interval_seconds=fast_interval_seconds,
                required_providers=("VETO_CORE", "KRONOS"),
            ),
            multimodel_runtime_loop(
                pool,
                loader.load_fingpt_rows,
                interval_seconds=fingpt_interval_seconds,
                required_providers=("VETO_CORE", "KRONOS"),
            ),
            multimodel_runtime_loop(
                pool,
                loader.load_next_kronos_rows,
                interval_seconds=interval_seconds,
                required_providers=("VETO_CORE", "KRONOS"),
            ),
        )
    finally:
        state.mark_not_ready("multimodel worker stopping")
        if pool is not None:
            await pool.close()
        health_task.cancel()
        await asyncio.gather(health_task, return_exceptions=True)


def main() -> None:
    asyncio.run(run())


if __name__ == "__main__":
    main()
