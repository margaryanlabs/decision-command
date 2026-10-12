from __future__ import annotations

import asyncio
import json
import os
import socket
from datetime import datetime, timezone

import asyncpg

from .connection import ConnectionSource, open_connection
from .model_specs import CHAMPION

LEASE_NAME="veto-intelligence-primary"
LEASE_TTL_SECONDS=45


async def fetch_latest_observed_market_ts(
    conn: asyncpg.Connection,
    *,
    since: datetime | None = None,
) -> datetime | None:
    """Return actual primary market *source* freshness, never ACK recency.

    A delayed retry can insert a day-old trade just now. Its fresh received_at
    must not promote /readyz, runtime heartbeat or any trading decision to LIVE.
    Only primary Bybit trades/books currently drive the canonical decision
    engine. Auxiliary providers need explicit qualification before promotion.
    """
    where_clause = "where venue='bybit' and feed in ('trades','orderbook')"
    if since is not None:
        where_clause += " and received_at >= $1"
    query = f"""
        select max(least(observed_at, received_at))
        from veto.ingestion_checkpoints
        {where_clause}
    """
    if since is None:
        return await conn.fetchval(query)
    return await conn.fetchval(
        query,
        since,
    )


async def fetch_latest_signal_ts(conn: asyncpg.Connection) -> datetime | None:
    """Return signal freshness from the compact public latest projection."""
    return await conn.fetchval(
        "select max(event_ts) from public.veto_trade_admission_latest"
    )


def worker_id() -> str:
    return os.getenv("VETO_WORKER_ID") or f"{socket.gethostname()}-{os.getpid()}"


async def acquire_worker_lease(source:ConnectionSource,wid:str,ttl_seconds:int=LEASE_TTL_SECONDS)->bool:
    if not wid.strip(): raise ValueError("Worker id required.")
    if ttl_seconds<15 or ttl_seconds>300: raise ValueError("Lease TTL must be 15..300 seconds.")
    conn=await open_connection(source)
    try: return bool(await conn.fetchval("select veto.acquire_worker_lease($1,$2,$3)",LEASE_NAME,wid,ttl_seconds))
    finally: await conn.close()


async def release_worker_lease(source:ConnectionSource,wid:str)->bool:
    if not wid.strip(): raise ValueError("Worker id required.")
    conn=await open_connection(source)
    try: return bool(await conn.fetchval("select veto.release_worker_lease($1,$2)",LEASE_NAME,wid))
    finally: await conn.close()


async def _record_incident(conn:asyncpg.Connection,wid:str,event_type:str,previous_status:str|None,current_status:str,severity:str,detail:str|None,metadata:dict|None=None):
    await conn.execute(
        """insert into veto.runtime_incidents(worker_id,severity,event_type,previous_status,current_status,detail,metadata)
        values($1,$2,$3,$4,$5,$6,$7::jsonb)""",
        wid,severity,event_type,previous_status,current_status,detail,json.dumps(metadata or {}),
    )


async def mark_stopping(source:ConnectionSource,wid:str,detail:str="Worker shutting down gracefully."):
    conn=await open_connection(source)
    try:
        previous=await conn.fetchval("select status from veto.runtime_heartbeats where worker_id=$1",wid)
        await conn.execute("update veto.runtime_heartbeats set heartbeat_at=now(),status='STOPPING',detail=$2 where worker_id=$1",wid,detail)
        if previous!="STOPPING":
            await _record_incident(conn,wid,"WORKER_STOPPING",previous,"STOPPING","INFO",detail)
    finally: await conn.close()


async def publish_runtime_health(source:ConnectionSource,symbols:list[str],wid:str,started_at:datetime)->dict:
    """Publish runtime health using one existing worker-pool session when available.

    Health must remain lightweight: it must never scan full signal history or open a burst of
    independent Supavisor session connections every heartbeat cycle.
    """
    conn=await open_connection(source)
    try:
        lease_ok=bool(await conn.fetchval(
            "select veto.acquire_worker_lease($1,$2,$3)",
            LEASE_NAME,wid,LEASE_TTL_SECONDS,
        ))
        if not lease_ok: raise RuntimeError("Primary intelligence worker lease is held by another worker.")
        champion_version=await conn.fetchval(
            "select champion_version from veto.research_champion_state where singleton=true"
        )
        champion=str(champion_version or CHAMPION.version)
        active_dynamic_shadows=int(await conn.fetchval(
            """select count(*) from veto.shadow_enrollments
               where status='ENROLLED_SHADOW' and expires_at>now()"""
        ) or 0)
        previous=await conn.fetchval("select status from veto.runtime_heartbeats where worker_id=$1",wid)
        last_market=await fetch_latest_observed_market_ts(conn)
        last_signal=await fetch_latest_signal_ts(conn)
        now=datetime.now(timezone.utc); freshness=None if last_market is None else max(0.0,(now-last_market).total_seconds())
        status="HEALTHY" if freshness is not None and freshness<=10 else "DEGRADED"
        detail=None if status=="HEALTHY" else ("No market events observed yet." if freshness is None else f"Market data stale for {freshness:.1f}s")
        await conn.execute("select veto.mark_stale_runtime_workers()")
        await conn.execute("""insert into veto.runtime_heartbeats(worker_id,started_at,heartbeat_at,symbols,research_champion_version,active_dynamic_shadows,last_market_event_at,last_signal_at,status,detail)
            values($1,$2,now(),$3,$4,$5,$6,$7,$8,$9)
            on conflict(worker_id) do update set heartbeat_at=excluded.heartbeat_at,symbols=excluded.symbols,research_champion_version=excluded.research_champion_version,active_dynamic_shadows=excluded.active_dynamic_shadows,last_market_event_at=excluded.last_market_event_at,last_signal_at=excluded.last_signal_at,status=excluded.status,detail=excluded.detail""",
            wid,started_at,symbols,champion,active_dynamic_shadows,last_market,last_signal,status,detail,
        )
        if previous!=status:
            severity="WARN" if status=="DEGRADED" else "INFO"
            event_type="MARKET_DATA_STALE" if status=="DEGRADED" else "RUNTIME_RECOVERED"
            await _record_incident(conn,wid,event_type,previous,status,severity,detail,{"freshness_seconds":freshness,"champion":champion,"symbols":symbols})
        return {"worker_id":wid,"status":status,"freshness_seconds":freshness,"champion":champion,"active_dynamic_shadows":active_dynamic_shadows}
    finally: await conn.close()


async def runtime_health_loop(source:ConnectionSource,symbols:list[str],wid:str|None=None,interval_seconds:int=15):
    wid=wid or worker_id(); started_at=datetime.now(timezone.utc)
    while True:
        try: await publish_runtime_health(source,symbols,wid,started_at)
        except asyncio.CancelledError: raise
        except Exception as exc: print(f"runtime-health error: {exc}")
        await asyncio.sleep(interval_seconds)
