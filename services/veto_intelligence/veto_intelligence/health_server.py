from __future__ import annotations

import asyncio
import json
from datetime import datetime, timezone, timedelta


class HealthState:
    def __init__(self):
        self.started_at=datetime.now(timezone.utc)
        self.ready=False
        self.deployment_ready=False
        self.handoff_pending=False
        self.detail="starting"
        # Independent from HTTP liveness and primary market readiness.
        # Only a freshly persisted server autonomy cycle counts as evidence.
        self.governor_monitor_enabled=False
        self.governor_checked_at:datetime|None=None
        self.governor_last_cycle_at:datetime|None=None
        self.governor_detail="governed paper monitor not initialized"

    def observe_governor(
        self,
        last_cycle_at:datetime|None,
        detail:str="database evidence observed",
        *,
        checked_at:datetime|None=None,
    ):
        """Evidence may contain WAIT, not an authorized trade. Never infer READY."""
        if last_cycle_at is not None and (
            last_cycle_at.tzinfo is None
            or last_cycle_at.utcoffset() is None
        ):
            raise ValueError("governor timestamp must have a timezone")
        self.governor_monitor_enabled=True
        self.governor_checked_at=checked_at or datetime.now(timezone.utc)
        self.governor_last_cycle_at=last_cycle_at
        self.governor_detail=detail

    def governor_report(self, *, now:datetime|None=None)->tuple[bool,dict]:
        now=now or datetime.now(timezone.utc)
        checked_age=(now-self.governor_checked_at).total_seconds() if self.governor_checked_at else None
        cycle_age=(now-self.governor_last_cycle_at).total_seconds() if self.governor_last_cycle_at else None
        fresh=bool(
            self.governor_monitor_enabled
            and checked_age is not None and -5<=checked_age<=90
            and cycle_age is not None and -5<=cycle_age<=180
        )
        return fresh,{
            "status":"recorded_wait_or_ready" if fresh else (
                "monitor_disabled" if not self.governor_monitor_enabled else "stale_or_unavailable"
            ),
            "fresh_recorded_cycle":fresh,
            "last_cycle_at":self.governor_last_cycle_at.isoformat() if self.governor_last_cycle_at else None,
            "cycle_age_seconds":round(cycle_age,1) if cycle_age is not None else None,
            "monitor_age_seconds":round(checked_age,1) if checked_age is not None else None,
            "detail":self.governor_detail,
            "proves_ready_trade":False,
            "grants_execution_authority":False,
            "live_order_permission":False,
        }

    def mark_ready(self,detail:str="worker initialized"):
        self.ready=True; self.handoff_pending=False; self.detail=detail

    def mark_not_ready(self,detail:str):
        self.ready=False; self.handoff_pending=False; self.detail=detail

    def mark_initialized(self, detail: str = "worker initialized, waiting for live market evidence"):
        """Allow deployment after DB lease and engine startup, not fresh trade data.

        Market decision and live execution gates are governed independently by
        /market-readyz and the risk/admission checks. Deployment must not fail
        solely because an illiquid asset has no trade in the last 10 seconds.
        """
        self.deployment_ready=True
        self.handoff_pending=False
        self.detail=detail

    def mark_stopping(self,detail:str="worker stopping"):
        # A draining container must not keep publishing a valid governor proof.
        self.governor_monitor_enabled=False
        self.governor_checked_at=None
        self.governor_last_cycle_at=None
        self.governor_detail="worker stopping"
        self.deployment_ready=False
        self.ready=False
        self.handoff_pending=False
        self.detail=detail

    def mark_handoff_pending(self):
        """Railway can drain the prior leader only after accepting new standby.

        DB lease still fences all market ingestion. This is only deployment
        acceptance, NOT an assertion of fresh market data or worker ownership.
        """
        self.ready=False
        self.handoff_pending=True
        self.detail="waiting for primary-worker lease handoff"


async def _handle(reader:asyncio.StreamReader,writer:asyncio.StreamWriter,state:HealthState):
    try:
        line=await asyncio.wait_for(reader.readline(),timeout=2)
        parts=line.decode("latin1",errors="ignore").strip().split()
        path=parts[1] if len(parts)>=2 else "/"
        while True:
            header=await asyncio.wait_for(reader.readline(),timeout=2)
            if header in (b"\r\n",b"\n",b""): break
        if path=="/healthz":
            code=200; body={"status":"ok","uptime_seconds":int((datetime.now(timezone.utc)-state.started_at).total_seconds())}
        elif path=="/readyz":
            # An exclusive-leader Railway rollout must accept a standby before
            # Railway drains the old lease holder. Never claim market readiness.
            accepted=state.deployment_ready or state.ready or state.handoff_pending
            code=200 if accepted else 503
            body={
                "status":"ready" if state.ready else (
                    "initialized_no_market" if state.deployment_ready else (
                        "handoff_pending" if state.handoff_pending else "not_ready"
                    )
                ),
                "market_ready":state.ready,
                "detail":state.detail,
            }
        elif path=="/governed-paper-readyz":
            # Unlike /healthz and /readyz, this is a genuine observed
            # governor write-freshness check. WAIT counts as a valid cycle,
            # but never becomes permission to place real or virtual orders.
            fresh,body=state.governor_report()
            code=200 if fresh else 503
        elif path=="/market-readyz":
            # Strict readiness, suitable for actual source-health monitoring.
            code=200 if state.ready else 503
            body={"status":"ready" if state.ready else "not_ready",
                  "market_ready":state.ready,"detail":state.detail}
        else:
            code=404; body={"status":"not_found"}
        payload=json.dumps(body,separators=(",",":"),ensure_ascii=False).encode()
        status_text={200:"OK",404:"Not Found",503:"Service Unavailable"}[code]
        writer.write(f"HTTP/1.1 {code} {status_text}\r\nContent-Type: application/json\r\nContent-Length: {len(payload)}\r\nConnection: close\r\n\r\n".encode()+payload)
        await writer.drain()
    except Exception:
        pass
    finally:
        writer.close()
        try: await writer.wait_closed()
        except Exception: pass


async def serve_health(state:HealthState,host:str,port:int):
    server=await asyncio.start_server(lambda r,w:_handle(r,w,state),host,port)
    async with server:
        await server.serve_forever()
