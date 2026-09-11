from __future__ import annotations

from typing import Iterable

import asyncpg

from .paper_capital_context import load_bound_paper_capital_context


PAPER_INTENT_RISK_RECONCILER_VERSION = "paper-intent-risk-reconciler-v1"


def intent_loss_streak(realized_pnls_desc: Iterable[float]) -> int:
    """Count consecutive completed losing intents, not individual venue fills."""
    streak = 0
    for value in realized_pnls_desc:
        pnl = float(value)
        if pnl < -1e-9:
            streak += 1
        elif pnl > 1e-9:
            break
        # Flat/opening intents do not create or reset a realized loss streak.
    return streak


async def reconcile_paper_intent_loss_streak(pool: asyncpg.Pool, *, limit: int = 100) -> int:
    if limit <= 0:
        raise ValueError("limit must be positive")
    async with pool.acquire() as conn:
        context, _ = await load_bound_paper_capital_context(conn)
        if context is None:
            return 0
        rows = await conn.fetch(
            """select a.intent_id::text intent_id,
                      sum(a.realized_pnl_delta_usd)::float realized_pnl_usd,
                      max(a.applied_at) completed_at
                 from veto.paper_fill_applications a
                where a.paper_portfolio_id=$1::uuid
                group by a.intent_id
               having count(*) = (
                 select count(*) from veto.paper_execution_fills f
                  where f.intent_id=a.intent_id
               )
                order by max(a.applied_at) desc
                limit $2""",
            context.paper_portfolio_id,
            limit,
        )
        streak = intent_loss_streak(float(row["realized_pnl_usd"] or 0.0) for row in rows)
        result = await conn.execute(
            """update veto.paper_portfolio_risk_state
                  set consecutive_losses=$2,updated_at=now()
                where paper_portfolio_id=$1::uuid
                  and consecutive_losses is distinct from $2""",
            context.paper_portfolio_id,
            streak,
        )
        return int(result.endswith("1"))
