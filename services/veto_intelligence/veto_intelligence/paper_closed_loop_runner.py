from __future__ import annotations

import asyncio

import asyncpg

from .paper_accounting_runner import apply_pending_paper_fills, mark_bound_paper_positions
from .paper_autonomy_bridge import evaluate_paper_autonomy_cycles
from .paper_intent_risk_reconciler import reconcile_paper_intent_loss_streak
from .paper_pretrade_runner import produce_paper_pretrade_evidence


PAPER_CLOSED_LOOP_VERSION = "paper-closed-loop-v2-partial-fills"


async def paper_closed_loop_tick(pool: asyncpg.Pool, symbols: tuple[str, ...]) -> None:
    try:
        await mark_bound_paper_positions(pool)
    except asyncio.CancelledError:
        raise
    except Exception as exc:
        print(f"paper-mark error: {exc}")

    try:
        await produce_paper_pretrade_evidence(pool, symbols)
    except asyncio.CancelledError:
        raise
    except Exception as exc:
        print(f"paper-pretrade error: {exc}")

    try:
        await evaluate_paper_autonomy_cycles(pool, symbols)
    except asyncio.CancelledError:
        raise
    except Exception as exc:
        print(f"paper-autonomy-bridge error: {exc}")

    try:
        await apply_pending_paper_fills(pool)
    except asyncio.CancelledError:
        raise
    except Exception as exc:
        print(f"paper-accounting error: {exc}")

    try:
        await reconcile_paper_intent_loss_streak(pool)
    except asyncio.CancelledError:
        raise
    except Exception as exc:
        print(f"paper-intent-risk error: {exc}")


async def paper_closed_loop_loop(
    pool: asyncpg.Pool,
    symbols: tuple[str, ...],
    *,
    interval_seconds: int = 2,
) -> None:
    while True:
        await paper_closed_loop_tick(pool, symbols)
        await asyncio.sleep(interval_seconds)
