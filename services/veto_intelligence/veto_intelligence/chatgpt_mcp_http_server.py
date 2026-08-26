from __future__ import annotations

import contextlib
import os
import secrets
import time
from collections import defaultdict, deque
from urllib.parse import urlparse

import asyncpg
from starlette.applications import Starlette
from starlette.middleware.base import BaseHTTPMiddleware, RequestResponseEndpoint
from starlette.requests import Request
from starlette.responses import JSONResponse, PlainTextResponse, Response
from starlette.routing import Mount, Route

from .chatgpt_gateway_trust import GatewayTrustError, authorize_and_strip_gateway_headers
from .chatgpt_mcp_app import _runtime_port, mcp
from .chatgpt_production_config import validate_mcp_config
from .chatgpt_service import _dsn


def _positive_int(name: str, default: int, minimum: int, maximum: int) -> int:
    raw = os.getenv(name, str(default)).strip()
    try:
        value = int(raw)
    except ValueError as exc:
        raise RuntimeError(f"{name} must be an integer") from exc
    if value < minimum or value > maximum:
        raise RuntimeError(f"{name} must be between {minimum} and {maximum}")
    return value


def _allowed_origins() -> frozenset[str]:
    raw = os.getenv("VETO_MCP_ALLOWED_ORIGINS", "").strip()
    origins: set[str] = set()
    for item in raw.split(","):
        origin = item.strip().rstrip("/")
        if not origin:
            continue
        parsed = urlparse(origin)
        if parsed.scheme != "https" or not parsed.netloc or parsed.path not in ("", "/"):
            raise RuntimeError("VETO_MCP_ALLOWED_ORIGINS must contain comma-separated HTTPS origins")
        origins.add(origin)
    return frozenset(origins)


class PublicBoundaryMiddleware(BaseHTTPMiddleware):
    """Fail-closed HTTP boundary around the public MCP transport."""

    def __init__(self, app):
        super().__init__(app)
        self.max_body_bytes = _positive_int("VETO_MCP_MAX_BODY_BYTES", 1_048_576, 1024, 8_388_608)
        self.requests_per_minute = _positive_int("VETO_MCP_REQUESTS_PER_MINUTE", 120, 10, 6000)
        self.allowed_origins = _allowed_origins()
        self._requests: dict[str, deque[float]] = defaultdict(deque)

    async def dispatch(self, request: Request, call_next: RequestResponseEndpoint) -> Response:
        request_id = request.headers.get("x-request-id", "").strip()[:80] or secrets.token_hex(12)
        path = request.url.path

        if path.startswith("/mcp"):
            try:
                request.scope["headers"] = authorize_and_strip_gateway_headers(request.scope.get("headers", []))
            except GatewayTrustError:
                return JSONResponse(
                    {"error": "private_auth_ingress_rejected", "request_id": request_id},
                    status_code=403,
                    headers={"cache-control": "no-store"},
                )

            origin = request.headers.get("origin")
            if origin and origin.rstrip("/") not in self.allowed_origins:
                return JSONResponse({"error": "origin_not_allowed", "request_id": request_id}, status_code=403)

            content_length = request.headers.get("content-length")
            if content_length:
                try:
                    length = int(content_length)
                except ValueError:
                    return JSONResponse({"error": "invalid_content_length", "request_id": request_id}, status_code=400)
                if length < 0 or length > self.max_body_bytes:
                    return JSONResponse({"error": "request_too_large", "request_id": request_id}, status_code=413)

            forwarded = request.headers.get("x-forwarded-for", "")
            client_key = forwarded.split(",", 1)[0].strip() if forwarded else ""
            if not client_key and request.client:
                client_key = request.client.host
            client_key = client_key or "unknown"
            now = time.monotonic()
            bucket = self._requests[client_key]
            while bucket and now - bucket[0] >= 60:
                bucket.popleft()
            if len(bucket) >= self.requests_per_minute:
                return JSONResponse(
                    {"error": "rate_limited", "request_id": request_id},
                    status_code=429,
                    headers={"retry-after": "60"},
                )
            bucket.append(now)

        response = await call_next(request)
        response.headers["x-request-id"] = request_id
        response.headers["x-content-type-options"] = "nosniff"
        response.headers["referrer-policy"] = "no-referrer"
        response.headers["cache-control"] = "no-store"
        return response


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


async def domain_verification(_: Request) -> Response:
    token = os.getenv("VETO_DOMAIN_VERIFICATION_TOKEN", "").strip()
    if not token:
        return PlainTextResponse("not configured", status_code=404, headers={"cache-control": "no-store"})
    return PlainTextResponse(token, headers={"cache-control": "no-store"})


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
        Route("/.well-known/veto-domain-verification", domain_verification, methods=["GET"]),
        Mount("/", app=mcp_http_app),
    ],
    lifespan=lifespan,
)
app.add_middleware(PublicBoundaryMiddleware)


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
        timeout_keep_alive=_positive_int("VETO_MCP_KEEPALIVE_SECONDS", 15, 5, 120),
        timeout_graceful_shutdown=_positive_int("VETO_MCP_GRACEFUL_SHUTDOWN_SECONDS", 20, 5, 120),
        limit_concurrency=_positive_int("VETO_MCP_MAX_CONCURRENCY", 100, 10, 2000),
    )


if __name__ == "__main__":
    main()
