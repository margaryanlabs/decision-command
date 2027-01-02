"""Bound the single-worker research process before FastAPI reads a request body."""

import logging
import os
import time
from collections import deque
from hmac import compare_digest

from starlette.datastructures import Headers, MutableHeaders
from starlette.responses import JSONResponse

LOG = logging.getLogger("uvicorn.error")
MAX_BODY = 16 * 1024 * 1024


class InternalGuard:
    def __init__(self, app, limit=120):
        self.app = app
        self.limit = limit
        self.requests = deque()

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        start = time.monotonic()
        headers = Headers(scope=scope)

        async def audited(event):
            if event["type"] == "http.response.start":
                MutableHeaders(scope=event)["Cache-Control"] = "no-store"
                route = getattr(scope.get("route"), "path", "unmatched")
                LOG.info("quant route=%s status=%d ms=%d execution=false",
                         route, event["status"], (time.monotonic() - start) * 1000)
            await send(event)

        async def reject(code):
            response = JSONResponse({"status": "UNAVAILABLE", "execution_authorized": False},
                                    status_code=code, headers={"Retry-After": "60"} if code == 429 else None)
            await response(scope, receive, audited)

        secret = os.environ.get("VETO_QUANT_INTERNAL_TOKEN", "")
        auth = headers.getlist("authorization")
        if len(secret) < 32 or len(auth) != 1 or not compare_digest(auth[0].encode(), f"Bearer {secret}".encode()):
            return await reject(403)
        if os.getenv("EXECUTION_AUTHORIZED", "false") != "false":
            return await reject(503)
        if scope["path"] != "/v3/health":
            while self.requests and self.requests[0] <= start - 60:
                self.requests.popleft()
            if len(self.requests) >= self.limit:
                return await reject(429)
            self.requests.append(start)
        if scope["method"] not in {"GET", "POST"}:
            return await reject(405)
        if scope["method"] == "POST":
            if headers.get("content-type", "").split(";")[0].strip().lower() != "application/json":
                return await reject(415)
            if "content-encoding" in headers or "transfer-encoding" in headers:
                return await reject(415)
            sizes = headers.getlist("content-length")
            if len(sizes) != 1 or len(sizes[0]) > 10 or not sizes[0].isascii() or not sizes[0].isdigit():
                return await reject(411)
            if int(sizes[0]) > MAX_BODY:
                return await reject(413)
        await self.app(scope, receive, audited)
