from __future__ import annotations

from collections.abc import Mapping
from typing import Any


def trusted_headers_from_mcp_context(ctx: Any) -> dict[str, str]:
    """Extract HTTP transport headers from an injected MCP Context without guessing identity.

    The Python MCP SDK has exposed request metadata through slightly different context
    shapes across releases. This adapter reads only actual transport/request headers and
    returns an empty mapping for stdio or contexts without an HTTP request. Tool arguments
    are never treated as headers.
    """
    candidates: list[Any] = []

    direct_headers = getattr(ctx, "headers", None)
    if direct_headers is not None:
        candidates.append(direct_headers)

    request_context = getattr(ctx, "request_context", None)
    if request_context is not None:
        request = getattr(request_context, "request", None)
        if request is not None:
            candidates.append(getattr(request, "headers", None))
        meta = getattr(request_context, "meta", None)
        if meta is not None:
            candidates.append(getattr(meta, "headers", None))

    for raw in candidates:
        if raw is None:
            continue
        if isinstance(raw, Mapping):
            return {str(key): str(value) for key, value in raw.items()}
        items = getattr(raw, "items", None)
        if callable(items):
            try:
                return {str(key): str(value) for key, value in items()}
            except Exception:
                continue
    return {}
