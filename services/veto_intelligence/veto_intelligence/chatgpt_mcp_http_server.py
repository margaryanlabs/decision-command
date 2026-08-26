from __future__ import annotations

import contextlib
import os

import asyncpg
from starlette.applications import Starlette
from starlette.requests import Request
from starlette.responses import JSONResponse, PlainTextResponse, Response
from starlette.routing import Mount, Route

from .chatgpt_mcp_app import _runtime_port, mcp
from .chatgpt_production_config import validate_mcp_config
from .chatgpt_service import _dsn


async def health(_: Request) -> Response:
    return PlainTextResponse("ok", headers={"cache-control": "no-store"})


async def ready(request: Request) -> Response:
    config = validate_mcp_config()
    if not config.ready:
        return JSONResponse(
            {"status": "NOT_READY", "errors": list(config.errors)},
            status_code=503,
            headers={"cache-control": "no-store"},
        )
    try:
        pool: asyncpg.Pool = request.app.state.pool
        async with pool.acquire() as conn:
            await conn.fetchval("select 1")
    except Exception:
        return JSONResponse(
            {"status": "NOT_READY", "errors": ["database unavailable"]},
            status_code=503,
            headers={"cache-control": "no-store"},
        )
    return JSONResponse(
        {"status": "READY", "service": "chatgpt-mcp", "mcp_path": "/mcp"},
        headers={"cache-control": "no-store"},
    )


mcp_http_app = mcp.streamable_http_app()


@contextlib.asynccontextmanager
async def lifespan(app: Starlette):
    config = validate_mcp_config()
    if not config.ready:
        raise RuntimeError("ChatGPT MCP configuration invalid: " + "; ".join(config.errors))
    app.state.pool = await asyncpg.create_pool(_dsn(), min_size=1, max_size=2, command_timeout=10)
    try:
        async with mcp.session_manager.run():
            yield
    finally:
        await app.state.pool.close()


app = Starlette(
    debug=False,
    routes=[
        Route("/healthz", health, methods=["GET"]),
        Route("/readyz", ready, methods=["GET"]),
        Mount("/", app=mcp_http_app),
    ],
    lifespan=lifespan,
)


def main() -> None:
    import uvicorn

    path = os.getenv("VETO_MCP_PATH", "/mcp")
    if path != "/mcp":
        raise RuntimeError("mounted MCP HTTP server currently requires VETO_MCP_PATH=/mcp")
    uvicorn.run(
        app,
        host=os.getenv("VETO_MCP_HOST", "0.0.0.0"),
        port=_runtime_port(),
        log_level=os.getenv("VETO_MCP_LOG_LEVEL", "info"),
        access_log=False,
    )


if __name__ == "__main__":
    main()
