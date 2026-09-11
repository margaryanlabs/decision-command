from __future__ import annotations

import asyncio

import asyncpg

from .bot_autonomy_runner import evaluate_bot_autonomy_cycles
from .bot_control import BotMode
from .pretrade_runtime_runner import produce_pretrade_evidence


AUTONOMY_DISPATCH_VERSION = "autonomy-dispatch-v1"


async def _current_mode(pool: asyncpg.Pool) -> BotMode:
    async with pool.acquire() as conn:
        raw = await conn.fetchval(
            "select mode from veto.bot_control_state where singleton=true"
        )
    try:
        return BotMode(str(raw)) if raw is not None else BotMode.SIGNAL_ONLY
    except ValueError:
        return BotMode.SIGNAL_ONLY


async def observed_autonomy_tick(pool: asyncpg.Pool, symbols: tuple[str, ...]) -> None:
    mode = await _current_mode(pool)
    if mode is BotMode.ALGORITHMIC_PAPER:
        return
    try:
        await produce_pretrade_evidence(pool, symbols)
    except asyncio.CancelledError:
        raise
    except Exception as exc:
        print(f"pretrade-runtime error: {exc}")
    try:
        await evaluate_bot_autonomy_cycles(pool, symbols)
    except asyncio.CancelledError:
        raise
    except Exception as exc:
        print(f"bot-autonomy error: {exc}")


async def observed_autonomy_loop(
    pool: asyncpg.Pool,
    symbols: tuple[str, ...],
    *,
    interval_seconds: int = 5,
) -> None:
    while True:
        await observed_autonomy_tick(pool, symbols)
        await asyncio.sleep(interval_seconds)
