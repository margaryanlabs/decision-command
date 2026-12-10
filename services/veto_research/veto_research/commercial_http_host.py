"""Bounded ASGI ingress for existing UHI gateways; not a mounted route.

No network, credential logging, inference, billing or session authorization.
The trusted host supplies the exact configured origin and route path.
"""
import asyncio
from dataclasses import dataclass, field
import re

MAX_BYTES = 8192
MAX_HEADERS = 64
MAX_CHUNKS = 128


class IngressError(ValueError):
    def __init__(self, status):
        self.status = status
        super().__init__("INVALID_REQUEST")


@dataclass(frozen=True)
class Ingress:
    raw: bytes = field(repr=False)
    authorization: str = field(repr=False)
    origin: str
    content_type: str
    content_length: str | None
    content_encoding: str | None


async def read_ingress(scope, receive, *, expected_path, allowed_origin, timeout=5.0):
    if (scope.get("type") != "http" or scope.get("path") != expected_path
            or scope.get("query_string", b"") != b""):
        raise IngressError(404)
    if scope.get("method") != "POST":
        raise IngressError(405)
    if (not isinstance(allowed_origin, str) or not re.fullmatch(r"https://[a-z0-9.-]+(?::[0-9]{1,5})?", allowed_origin)
            or not isinstance(timeout, (int, float)) or isinstance(timeout, bool) or not 0 < timeout <= 10):
        raise IngressError(503)
    headers = scope.get("headers", [])
    if not isinstance(headers, (list, tuple)) or len(headers) > MAX_HEADERS:
        raise IngressError(400)
    selected = {}
    names = {b"authorization", b"origin", b"content-type", b"content-length", b"content-encoding", b"transfer-encoding"}
    for item in headers:
        if not isinstance(item, (tuple, list)) or len(item) != 2:
            raise IngressError(400)
        name, value = item
        if not isinstance(name, bytes) or not isinstance(value, bytes):
            raise IngressError(400)
        name = name.lower()
        if name not in names:
            continue
        if name in selected or len(value) > 8192 or any(c < 32 or c > 126 for c in value):
            raise IngressError(400)
        selected[name] = value.decode("ascii")
    origin = selected.get(b"origin")
    auth = selected.get(b"authorization", "")
    content_type = selected.get(b"content-type")
    length = selected.get(b"content-length")
    encoding = selected.get(b"content-encoding")
    if origin != allowed_origin:
        raise IngressError(403)
    if not re.fullmatch(r"Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+", auth):
        raise IngressError(401)
    if content_type is None or content_type.strip().lower() != "application/json" or encoding not in (None, "identity"):
        raise IngressError(415)
    if b"transfer-encoding" in selected and (length is not None or selected[b"transfer-encoding"].lower() != "chunked"):
        raise IngressError(400)
    if length is not None:
        if not re.fullmatch(r"[0-9]{1,5}", length) or int(length) == 0:
            raise IngressError(400)
        if int(length) > MAX_BYTES:
            raise IngressError(413)

    async def collect():
        body = bytearray()
        for _ in range(MAX_CHUNKS):
            message = await receive()
            if not isinstance(message, dict) or message.get("type") != "http.request":
                raise IngressError(400)
            chunk = message.get("body", b"")
            more = message.get("more_body", False)
            if not isinstance(chunk, bytes) or type(more) is not bool:
                raise IngressError(400)
            if len(body) + len(chunk) > MAX_BYTES:
                raise IngressError(413)
            body.extend(chunk)
            if not more:
                if not body or (length is not None and len(body) != int(length)):
                    raise IngressError(400)
                return bytes(body)
        raise IngressError(413)

    try:
        raw = await asyncio.wait_for(collect(), timeout=timeout)
    except TimeoutError:
        raise IngressError(408) from None
    return Ingress(raw, auth, origin, content_type, length, encoding)
