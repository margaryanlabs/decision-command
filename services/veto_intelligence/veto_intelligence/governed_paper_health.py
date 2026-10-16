"""Read-only VETO governor health from persisted, owner-bound PAPER cycles.

HTTP deployment liveness, market-feed readiness, and trading decisions are
independent. This monitor does not call a trading RPC or grant any authority.
"""
from __future__ import annotations

import asyncio
from datetime import datetime, timezone

import asyncpg

from .health_server import HealthState


# Paper autonomy binding is a single explicitly owner-scoped simulated portfolio.
# paper_portfolio_id/created_at has a partial index and avoids scanning all cycles.
_GOVERNOR_CYCLE_QUERY = """
select c.created_at
from veto.paper_autonomy_binding b
join lateral (
  select x.created_at from veto.bot_autonomy_cycles x
  where x.paper_portfolio_id=b.paper_portfolio_id
    and x.mode='ALGORITHMIC_PAPER'
  order by x.created_at desc limit 1
) c on true
where b.singleton=true and b.enabled=true
  and b.source_class='PAPER_SIMULATED'
  and b.capital_authority='PAPER_ONLY'
  and b.grants_execution_authority=false
  and b.grants_live_execution_authority=false
limit 1
"""


async def fetch_governed_paper_last_cycle(pool: asyncpg.Pool) -> datetime | None:
    async with pool.acquire() as conn:
        observed = await asyncio.wait_for(
            conn.fetchval(_GOVERNOR_CYCLE_QUERY),
            timeout=5.0,
        )
    if observed is None:
        return None
    if not isinstance(observed, datetime) or observed.tzinfo is None:
        raise ValueError("governor returned an invalid timestamp")
    return observed


async def governed_paper_health_loop(
    pool: asyncpg.Pool,
    state: HealthState,
    *,
    interval_seconds: int = 20,
) -> None:
    """Only a fresh DB-persisted cycle counts; WAIT is not a trade signal."""
    if not 5 <= interval_seconds <= 60:
        raise ValueError("governor health polling period must be 5–60 seconds")
    while True:
        try:
            last = await fetch_governed_paper_last_cycle(pool)
            state.observe_governor(
                last,
                detail="read-only governed paper DB proof",
            )
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            # No stale cached 'good' health after a failed DB probe.
            state.observe_governor(
                None,
                detail=f"governor proof unavailable ({type(exc).__name__})",
            )
        await asyncio.sleep(interval_seconds)
