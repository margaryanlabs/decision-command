from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal

import asyncpg


@dataclass(frozen=True)
class RestartBootstrapResult:
    session_id: str
    open_orders: int
    open_positions: int
    unknown_orders: int
    unprotected_positions: int
    reconciliation_fresh: bool
    can_resume: bool
    reasons: tuple[str, ...]


async def evaluate_restart_bootstrap(pool: asyncpg.Pool, session_id: str) -> RestartBootstrapResult:
    """Recover durable execution truth before execution may resume.

    The worker starts fail-closed: any UNKNOWN order, non-flat position without verified full stop
    coverage, or missing recent reconciliation prevents the session from returning to RUNNING.
    """
    async with pool.acquire() as conn:
        session = await conn.fetchrow(
            "select session_id,status from veto.execution_sessions where session_id=$1::uuid",
            session_id,
        )
        if session is None:
            raise RuntimeError(f"execution session not found: {session_id}")
        orders = await conn.fetchrow(
            """
            select
              count(*) filter (where status in ('PENDING_SUBMIT','ACCEPTED','PARTIALLY_FILLED','UNKNOWN')) as open_orders,
              count(*) filter (where status='UNKNOWN') as unknown_orders
            from veto.execution_orders where session_id=$1::uuid
            """,
            session_id,
        )
        positions = await conn.fetch(
            """
            select distinct on(exchange,symbol) exchange,symbol,side,qty,observed_at
            from veto.execution_position_snapshots
            where session_id=$1::uuid
            order by exchange,symbol,observed_at desc
            """,
            session_id,
        )
        protection = await conn.fetch(
            """
            select exchange,symbol,position_side,position_qty,stop_verified,covered_qty,last_verified_at
            from veto.protective_order_state where session_id=$1::uuid
            """,
            session_id,
        )
        reconciliation_fresh = bool(await conn.fetchval(
            """
            select coalesce(not mismatch,false)
            from veto.execution_reconciliation
            where session_id=$1::uuid and checked_at > now()-interval '20 seconds'
            order by checked_at desc limit 1
            """,
            session_id,
        ))

    protection_map={(str(r['exchange']),str(r['symbol'])):r for r in protection}
    open_positions=0
    unprotected=0
    for row in positions:
        qty=Decimal(str(row['qty'] or 0))
        if qty == 0:
            continue
        open_positions += 1
        p=protection_map.get((str(row['exchange']),str(row['symbol'])))
        covered=Decimal(str(p['covered_qty'] or 0)) if p else Decimal('0')
        verified=bool(p and p['stop_verified'])
        if not verified or covered + Decimal('0.00000001') < abs(qty):
            unprotected += 1

    open_orders=int(orders['open_orders'] or 0)
    unknown_orders=int(orders['unknown_orders'] or 0)
    reasons=[]
    if unknown_orders:
        reasons.append(f"{unknown_orders} UNKNOWN order(s) require exchange reconciliation")
    if unprotected:
        reasons.append(f"{unprotected} open position(s) lack verified full stop coverage")
    if not reconciliation_fresh:
        reasons.append("recent clean reconciliation evidence is missing")
    can_resume=not reasons
    return RestartBootstrapResult(session_id,open_orders,open_positions,unknown_orders,unprotected,reconciliation_fresh,can_resume,tuple(reasons))


async def enforce_restart_bootstrap(pool: asyncpg.Pool, session_id: str) -> RestartBootstrapResult:
    result=await evaluate_restart_bootstrap(pool,session_id)
    async with pool.acquire() as conn:
        if result.can_resume:
            await conn.execute(
                "update veto.execution_sessions set status='RUNNING',halt_reason=null where session_id=$1::uuid and status<>'CLOSED'",
                session_id,
            )
        else:
            reason='RESTART_BOOTSTRAP_BLOCKED: '+ '; '.join(result.reasons)
            await conn.execute(
                "update veto.execution_sessions set status='HALTED',halt_reason=$2 where session_id=$1::uuid and status<>'CLOSED'",
                session_id,reason,
            )
            await conn.execute(
                "insert into veto.execution_incidents(session_id,severity,incident_type,detail) values($1::uuid,'CRITICAL','RESTART_BOOTSTRAP',$2)",
                session_id,reason,
            )
    return result
