from __future__ import annotations

import asyncio

import asyncpg


async def _exists(conn: asyncpg.Connection, name: str) -> bool:
    return bool(await conn.fetchval("select to_regclass($1)", name))


async def sample_enterprise_sla(pool: asyncpg.Pool) -> int:
    async with pool.acquire() as conn:
        if not await _exists(conn,"veto.enterprise_sla_samples"):
            return 0
        heartbeat=await conn.fetchrow(
            """select status,last_market_event_at,heartbeat_at
               from veto.runtime_heartbeats
               order by heartbeat_at desc limit 1"""
        )
        if not heartbeat:
            return 0
        freshness=await conn.fetchval(
            "select extract(epoch from (now()-$1::timestamptz))",
            heartbeat["last_market_event_at"],
        ) if heartbeat["last_market_event_at"] else None
        availability=100.0 if str(heartbeat["status"]) == "HEALTHY" else 0.0
        contracts=await conn.fetch(
            "select contract_id from veto.enterprise_contracts where status in ('ACTIVE','SUSPENDED')"
        )
        written=0
        for contract in contracts:
            entitlement_breaches=int(await conn.fetchval(
                """select coalesce(jsonb_array_length(entitlement_breaches),0)
                   from veto.enterprise_usage_snapshots
                   where contract_id=$1 order by observed_at desc limit 1""",
                contract["contract_id"],
            ) or 0)
            await conn.execute(
                """insert into veto.enterprise_sla_samples(
                     contract_id,availability_pct,data_freshness_p95_seconds,
                     entitlement_breach_count,source_reference)
                   values($1,$2,$3,$4,$5)""",
                contract["contract_id"],availability,
                None if freshness is None else float(freshness),entitlement_breaches,
                f"runtime_heartbeats:{heartbeat['heartbeat_at'].isoformat()}",
            )
            written+=1
        return written


async def sla_sampling_loop(pool: asyncpg.Pool, *, interval_seconds: int=60) -> None:
    while True:
        try:
            await sample_enterprise_sla(pool)
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            print(f"sla-sampler error: {type(exc).__name__}: {exc}")
        await asyncio.sleep(interval_seconds)
