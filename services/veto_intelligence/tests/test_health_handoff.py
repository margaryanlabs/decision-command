"""Test lease-aware health endpoints without DB, orders or secrets."""
from __future__ import annotations
import asyncio
import json
from veto_intelligence.health_server import HealthState, _handle

async def _probe(state: HealthState, path: str) -> tuple[int, dict]:
    async def serve(reader, writer):
        await _handle(reader, writer, state)

    server = await asyncio.start_server(serve, "127.0.0.1", 0)
    try:
        port = server.sockets[0].getsockname()[1]
        reader, writer = await asyncio.open_connection("127.0.0.1", port)
        writer.write(f"GET {path} HTTP/1.1\r\nHost: localhost\r\n\r\n".encode())
        await writer.drain()
        response = await reader.read()
        writer.close()
        await writer.wait_closed()
        headers, body = response.split(b"\r\n\r\n", 1)
        return int(headers.split(b" ", 2)[1]), json.loads(body)
    finally:
        server.close()
        await server.wait_closed()

def test_standby_deploy_handoff_is_accepted_without_claiming_market_freshness():
    async def run():
        state = HealthState()
        assert (await _probe(state, "/readyz"))[0] == 503
        state.mark_handoff_pending()
        code, body = await _probe(state, "/readyz")
        assert code == 200
        assert body["status"] == "handoff_pending"
        assert body["market_ready"] is False
        code, body = await _probe(state, "/market-readyz")
        assert code == 503 and body["market_ready"] is False
    asyncio.run(run())

def test_handoff_is_never_reused_for_stale_feed_or_db_errors():
    async def run():
        state = HealthState()
        state.mark_handoff_pending()
        state.mark_not_ready("waiting for first post-lease market event")
        assert (await _probe(state, "/readyz"))[0] == 503
        state.mark_ready("fresh market feed")
        code, body = await _probe(state, "/readyz")
        assert code == 200 and body["market_ready"] is True
        assert (await _probe(state, "/market-readyz"))[0] == 200
        state.mark_not_ready("market feed stale")
        assert (await _probe(state, "/readyz"))[0] == 503
        assert (await _probe(state, "/market-readyz"))[0] == 503
        assert (await _probe(state, "/healthz"))[0] == 200
    asyncio.run(run())
