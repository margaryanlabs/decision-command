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
# Ten-asset trade streams are event-driven (some instruments go quiet >10s).
# This is only aggregate operational health; per-asset admission/risk gates
# retain their own stricter evidence checks and cannot inherit this threshold.
PRIMARY_MARKET_SOURCE_MAX_AGE_SECONDS = 30



async def fetch_latest_observed_market_ts(
    conn: asyncpg.Connection,
    *,
    symbols: list[str] | tuple[str, ...],
    since: datetime | None = None,
    venue: str = "bybit",
) -> datetime | None:
    """Return the OLDEST primary (trades AND orderbook) source observation.

    Heartbeat/readiness must never accept a single live BTC book while
    another symbol or its trade stream is stale. A delayed DB acknowledgement
    does not count as a new observation. Missing symbols/feeds fail closed.
    Only the configured primary venue can establish core trading readiness:
    auxiliary observations never grant trading authority.
    """
    if not symbols:
        return None
    requested = list(dict.fromkeys(str(symbol).upper() for symbol in symbols if symbol))
    if not requested or not venue:
        return None
    # Small indexed source projection: no raw history scan. The join starts
    # from the configured instrument universe, so a missing market/side cannot
    # disappear from the aggregate and masquerade as healthy.
    query = """
        with requested as (
            select unnest($1::text[]) as symbol
        ), observed as (
            select requested.symbol,
              max(c.observed_at) filter (where c.feed = 'trades') as trade_at,
              max(c.observed_at) filter (where c.feed = 'orderbook') as book_at
            from requested
            left join veto.ingestion_checkpoints c
              on c.symbol = requested.symbol and c.venue = $2
             and c.feed in ('trades', 'orderbook')
             and ($3::timestamptz is null or c.received_at >= $3)
             and c.observed_at <= now() + interval '5 seconds'
             and c.observed_at <= c.received_at + interval '5 seconds'
            group by requested.symbol
        )
        select case
          when count(*) = count(trade_at)
           and count(*) = count(book_at)
           and count(*) > 0
          then min(least(trade_at, book_at))
          else null end
        from observed
    """
    return await conn.fetchval(query, requested, venue, since)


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
        last_market=await fetch_latest_observed_market_ts(conn,symbols=symbols)
        last_signal=await fetch_latest_signal_ts(conn)
        now=datetime.now(timezone.utc); freshness=None if last_market is None else max(0.0,(now-last_market).total_seconds())
        status="HEALTHY" if freshness is not None and freshness<=PRIMARY_MARKET_SOURCE_MAX_AGE_SECONDS else "DEGRADED"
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
