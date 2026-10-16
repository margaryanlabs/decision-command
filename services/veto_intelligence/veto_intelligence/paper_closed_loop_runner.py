from __future__ import annotations

import asyncio
from collections.abc import Awaitable
from typing import TypeVar

import asyncpg

from .paper_accounting_runner import apply_pending_paper_fills, mark_bound_paper_positions
from .paper_autonomy_bridge import evaluate_paper_autonomy_cycles
from .paper_intent_risk_reconciler import reconcile_paper_intent_loss_streak
from .paper_pretrade_runner import produce_paper_pretrade_evidence


PAPER_CLOSED_LOOP_VERSION = "paper-closed-loop-v4-rotating-symbols"
# Keep a whole-market full cycle bounded by small batches. The former
# all-symbols bridge was regularly timing out at 60s and starving later stages.
# No risk gate is weakened and no paper or live order can be created by batching.
PAPER_SYMBOLS_PER_TICK = 2


def rotating_paper_symbol_batch(
    symbols: tuple[str, ...], cursor: int, size: int = PAPER_SYMBOLS_PER_TICK
) -> tuple[tuple[str, ...], int]:
    """Cycle over every enabled instrument without repeatedly favoring BTC/ETH."""
    if not symbols:
        return (), 0
    if size < 1 or size > 4:
        raise ValueError("paper symbol batch must stay between 1 and 4")
    unique = tuple(dict.fromkeys(symbols))
    start = cursor % len(unique)
    batch = tuple(unique[(start + i) % len(unique)] for i in range(min(size, len(unique))))
    return batch, (start + len(batch)) % len(unique)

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
        timeout_seconds=60,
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
    cursor = 0
    while True:
        batch, cursor = rotating_paper_symbol_batch(symbols, cursor)
        # Accounting, mark and risk reconciliation still execute every tick.
        # Only the expensive pretrade and governed-strategy evaluation rotate.
        await paper_closed_loop_tick(pool, batch)
        await asyncio.sleep(interval_seconds)
