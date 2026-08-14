from __future__ import annotations

import asyncio
import json

import asyncpg


async def serve_autopilot_health(pool: asyncpg.Pool, *, worker_key: str, host: str = "0.0.0.0", port: int = 8081) -> None:
    async def handle(reader: asyncio.StreamReader, writer: asyncio.StreamWriter) -> None:
        try:
            request=await asyncio.wait_for(reader.readline(),timeout=2)
            path=request.decode(errors='ignore').split(' ')[1] if b' ' in request else '/healthz'
            async with pool.acquire() as conn:
                row=await conn.fetchrow(
                    """select status,bootstrap_ok,bootstrap_detail,last_heartbeat_at,
                       last_heartbeat_at > now()-interval '15 seconds' as heartbeat_fresh
                       from veto.autopilot_worker_state where worker_key=$1""",worker_key,
                )
            ready=bool(row and row['status']=='RUNNING' and row['bootstrap_ok'] and row['heartbeat_fresh'])
            live=bool(row and row['heartbeat_fresh'])
            ok=live if path=='/healthz' else ready
            body=json.dumps({
                'ok':ok,
                'ready':ready,
                'worker_key':worker_key,
                'status':str(row['status']) if row else 'UNKNOWN',
                'bootstrap_ok':bool(row['bootstrap_ok']) if row else False,
                'detail':str(row['bootstrap_detail'] or '') if row else 'worker state missing',
            }).encode()
            status=b'200 OK' if ok else b'503 Service Unavailable'
            writer.write(b'HTTP/1.1 '+status+b'\r\nContent-Type: application/json\r\nContent-Length: '+str(len(body)).encode()+b'\r\nConnection: close\r\n\r\n'+body)
            await writer.drain()
        except Exception:
            pass
        finally:
            writer.close()
            try: await writer.wait_closed()
            except Exception: pass
    server=await asyncio.start_server(handle,host,port)
    async with server:
        await server.serve_forever()
