from __future__ import annotations

import asyncio
from collections.abc import Awaitable
from typing import TypeVar

import asyncpg

from .paper_accounting_runner import apply_pending_paper_fills, mark_bound_paper_positions
from .paper_autonomy_bridge import evaluate_paper_autonomy_cycles
from .paper_intent_risk_reconciler import reconcile_paper_intent_loss_streak
from .paper_pretrade_runner import produce_paper_pretrade_evidence


PAPER_CLOSED_LOOP_VERSION = "paper-closed-loop-v3-stage-timeouts"
_STAGE_RESULT = TypeVar("_STAGE_RESULT")


async def _run_stage(
    name: str,
    operation: Awaitable[_STAGE_RESULT],
    *,
    timeout_seconds: float,
) -> _STAGE_RESULT | None:
    """Run one PAPER stage without allowing it to stall the whole closed loop.

    PAPER remains fail-closed: a failed/timed-out stage contributes no authority,
    but later reconciliation/observation stages still get a chance to run.
    """
    try:
        result = await asyncio.wait_for(operation, timeout=timeout_seconds)
    except asyncio.CancelledError:
        raise
    except TimeoutError:
        print(f"{name} timeout after {timeout_seconds:.0f}s")
        return None
    except Exception as exc:
        print(f"{name} error: {exc}")
        return None

    if isinstance(result, int) and not isinstance(result, bool) and result > 0:
        print(f"{name} wrote {result}")
    return result


async def paper_closed_loop_tick(pool: asyncpg.Pool, symbols: tuple[str, ...]) -> None:
    await _run_stage(
        "paper-mark",
        mark_bound_paper_positions(pool),
        timeout_seconds=10,
    )
    await _run_stage(
        "paper-pretrade",
        produce_paper_pretrade_evidence(pool, symbols),
        timeout_seconds=30,
    )
    await _run_stage(
        "paper-autonomy-bridge",
        evaluate_paper_autonomy_cycles(pool, symbols),
        timeout_seconds=15,
    )
    await _run_stage(
        "paper-accounting",
        apply_pending_paper_fills(pool),
        timeout_seconds=15,
    )
    await _run_stage(
        "paper-intent-risk",
        reconcile_paper_intent_loss_streak(pool),
        timeout_seconds=10,
    )


async def paper_closed_loop_loop(
    pool: asyncpg.Pool,
    symbols: tuple[str, ...],
    *,
    interval_seconds: int = 2,
) -> None:
    while True:
        await paper_closed_loop_tick(pool, symbols)
        await asyncio.sleep(interval_seconds)
