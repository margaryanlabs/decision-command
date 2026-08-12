from __future__ import annotations

import asyncio
import json
import os
import socket
from datetime import datetime, timezone

import asyncpg

from .connection import open_connection
from .research_champion import load_research_champion
from .shadow_enrollment import list_enrolled_shadows

LEASE_NAME="veto-intelligence-primary"
LEASE_TTL_SECONDS=45


async def fetch_latest_observed_market_ts(
    conn: asyncpg.Connection,
    *,
    since: datetime | None = None,
) -> datetime | None:
    """Return the freshest timestamp across independent observed-data feeds."""
    where_market = "" if since is None else "where received_ts >= $1"
    where_feature = "" if since is None else "where event_ts >= $1"
    query = f"""
        select max(observed_at)
        from (
            select max(received_ts) as observed_at
            from veto.market_events {where_market}
            union all
            select max(received_ts) as observed_at
            from veto.orderbook_snapshots {where_market}
            union all
            select max(event_ts) as observed_at
            from veto.feature_snapshots {where_feature}
        ) observed_feeds
    """
    if since is None:
        return await conn.fetchval(query)
    return await conn.fetchval(
        query,
        since,
    )


def worker_id() -> str:
    return os.getenv("VETO_WORKER_ID") or f"{socket.gethostname()}-{os.getpid()}"


async def acquire_worker_lease(dsn:str,wid:str,ttl_seconds:int=LEASE_TTL_SECONDS)->bool:
    if not wid.strip(): raise ValueError("Worker id required.")
    if ttl_seconds<15 or ttl_seconds>300: raise ValueError("Lease TTL must be 15..300 seconds.")
    conn=await open_connection(dsn)
    try: return bool(await conn.fetchval("select veto.acquire_worker_lease($1,$2,$3)",LEASE_NAME,wid,ttl_seconds))
    finally: await conn.close()


async def release_worker_lease(dsn:str,wid:str)->bool:
    if not wid.strip(): raise ValueError("Worker id required.")
    conn=await open_connection(dsn)
    try: return bool(await conn.fetchval("select veto.release_worker_lease($1,$2)",LEASE_NAME,wid))
    finally: await conn.close()


async def _record_incident(conn:asyncpg.Connection,wid:str,event_type:str,previous_status:str|None,current_status:str,severity:str,detail:str|None,metadata:dict|None=None):
    await conn.execute(
        """insert into veto.runtime_incidents(worker_id,severity,event_type,previous_status,current_status,detail,metadata)
        values($1,$2,$3,$4,$5,$6,$7::jsonb)""",
        wid,severity,event_type,previous_status,current_status,detail,json.dumps(metadata or {}),
    )


async def mark_stopping(dsn:str,wid:str,detail:str="Worker shutting down gracefully."):
    conn=await open_connection(dsn)
    try:
        previous=await conn.fetchval("select status from veto.runtime_heartbeats where worker_id=$1",wid)
        await conn.execute("update veto.runtime_heartbeats set heartbeat_at=now(),status='STOPPING',detail=$2 where worker_id=$1",wid,detail)
        if previous!="STOPPING":
            await _record_incident(conn,wid,"WORKER_STOPPING",previous,"STOPPING","INFO",detail)
    finally: await conn.close()


async def publish_runtime_health(dsn:str,symbols:list[str],wid:str,started_at:datetime)->dict:
    lease_ok=await acquire_worker_lease(dsn,wid)
    if not lease_ok: raise RuntimeError("Primary intelligence worker lease is held by another worker.")
    champion=await load_research_champion(dsn); enrolled=await list_enrolled_shadows(dsn)
    conn=await open_connection(dsn)
    try:
        previous=await conn.fetchval("select status from veto.runtime_heartbeats where worker_id=$1",wid)
        last_market=await fetch_latest_observed_market_ts(conn)
        last_signal=await conn.fetchval("select max(created_at) from veto.signal_observations")
        now=datetime.now(timezone.utc); freshness=None if last_market is None else max(0.0,(now-last_market).total_seconds())
        status="HEALTHY" if freshness is not None and freshness<=10 else "DEGRADED"
        detail=None if status=="HEALTHY" else ("No market events observed yet." if freshness is None else f"Market data stale for {freshness:.1f}s")
        await conn.execute("select veto.mark_stale_runtime_workers()")
        await conn.execute("""insert into veto.runtime_heartbeats(worker_id,started_at,heartbeat_at,symbols,research_champion_version,active_dynamic_shadows,last_market_event_at,last_signal_at,status,detail)
            values($1,$2,now(),$3,$4,$5,$6,$7,$8,$9)
            on conflict(worker_id) do update set heartbeat_at=excluded.heartbeat_at,symbols=excluded.symbols,research_champion_version=excluded.research_champion_version,active_dynamic_shadows=excluded.active_dynamic_shadows,last_market_event_at=excluded.last_market_event_at,last_signal_at=excluded.last_signal_at,status=excluded.status,detail=excluded.detail""",
            wid,started_at,symbols,champion.version,len(enrolled),last_market,last_signal,status,detail,
        )
        if previous!=status:
            severity="WARN" if status=="DEGRADED" else "INFO"
            event_type="MARKET_DATA_STALE" if status=="DEGRADED" else "RUNTIME_RECOVERED"
            await _record_incident(conn,wid,event_type,previous,status,severity,detail,{"freshness_seconds":freshness,"champion":champion.version,"symbols":symbols})
        return {"worker_id":wid,"status":status,"freshness_seconds":freshness,"champion":champion.version,"active_dynamic_shadows":len(enrolled)}
    finally: await conn.close()


async def runtime_health_loop(dsn:str,symbols:list[str],wid:str|None=None,interval_seconds:int=15):
    wid=wid or worker_id(); started_at=datetime.now(timezone.utc)
    while True:
        try: await publish_runtime_health(dsn,symbols,wid,started_at)
        except asyncio.CancelledError: raise
        except Exception as exc: print(f"runtime-health error: {exc}")
        await asyncio.sleep(interval_seconds)
