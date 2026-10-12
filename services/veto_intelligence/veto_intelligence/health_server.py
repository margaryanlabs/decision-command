from __future__ import annotations

import asyncio
import json
from datetime import datetime, timezone


class HealthState:
    def __init__(self):
        self.started_at=datetime.now(timezone.utc)
        self.ready=False
        self.deployment_ready=False
        self.handoff_pending=False
        self.detail="starting"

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
