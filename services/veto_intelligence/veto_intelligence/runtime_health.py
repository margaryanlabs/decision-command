from __future__ import annotations

import asyncio
import os
import socket
from datetime import datetime, timezone

import asyncpg

from .research_champion import load_research_champion
from .shadow_enrollment import list_enrolled_shadows


def worker_id() -> str:
    return os.getenv("VETO_WORKER_ID") or f"{socket.gethostname()}-{os.getpid()}"


async def publish_runtime_health(dsn:str, symbols:list[str], wid:str, started_at:datetime) -> dict:
    champion=await load_research_champion(dsn)
    enrolled=await list_enrolled_shadows(dsn)
    conn=await asyncpg.connect(dsn)
    try:
        last_market=await conn.fetchval("select max(received_at) from veto.market_events")
        last_signal=await conn.fetchval("select max(created_at) from veto.signal_observations")
        now=datetime.now(timezone.utc)
        freshness=None if last_market is None else max(0.0,(now-last_market).total_seconds())
        status="HEALTHY" if freshness is not None and freshness<=10 else "DEGRADED"
        detail=None if status=="HEALTHY" else ("No market events observed yet." if freshness is None else f"Market data stale for {freshness:.1f}s")
        await conn.execute(
            """insert into veto.runtime_heartbeats(worker_id,started_at,heartbeat_at,symbols,research_champion_version,active_dynamic_shadows,last_market_event_at,last_signal_at,status,detail)
            values($1,$2,now(),$3,$4,$5,$6,$7,$8,$9)
            on conflict(worker_id) do update set heartbeat_at=excluded.heartbeat_at,symbols=excluded.symbols,research_champion_version=excluded.research_champion_version,active_dynamic_shadows=excluded.active_dynamic_shadows,last_market_event_at=excluded.last_market_event_at,last_signal_at=excluded.last_signal_at,status=excluded.status,detail=excluded.detail""",
            wid,started_at,symbols,champion.version,len(enrolled),last_market,last_signal,status,detail,
        )
        return {"worker_id":wid,"status":status,"freshness_seconds":freshness,"champion":champion.version,"active_dynamic_shadows":len(enrolled)}
    finally:
        await conn.close()


async def runtime_health_loop(dsn:str,symbols:list[str],interval_seconds:int=15):
    wid=worker_id(); started_at=datetime.now(timezone.utc)
    while True:
        try:
            await publish_runtime_health(dsn,symbols,wid,started_at)
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            print(f"runtime-health error: {exc}")
        await asyncio.sleep(interval_seconds)
