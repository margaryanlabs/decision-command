from __future__ import annotations

import asyncio
import json
from datetime import datetime, timezone


class HealthState:
    def __init__(self):
        self.started_at=datetime.now(timezone.utc)
        self.ready=False
        self.detail="starting"

    def mark_ready(self,detail:str="worker initialized"):
        self.ready=True; self.detail=detail

    def mark_not_ready(self,detail:str):
        self.ready=False; self.detail=detail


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
            code=200 if state.ready else 503; body={"status":"ready" if state.ready else "not_ready","detail":state.detail}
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
