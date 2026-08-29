from __future__ import annotations

import os
import threading
import time
import uuid
from collections import defaultdict, deque
from dataclasses import dataclass
from typing import Any


class PublicRateLimitExceeded(RuntimeError):
    pass


@dataclass(frozen=True)
class RequestContext:
    request_id: str
    tool: str
    started_monotonic: float


_LOCK = threading.Lock()
_CALLS: dict[str, deque[float]] = defaultdict(deque)


def _env_int(name: str, default: int, *, minimum: int, maximum: int) -> int:
    raw = os.getenv(name)
    if raw is None or not raw.strip():
        return default
    try:
        value = int(raw)
    except ValueError as exc:
        raise RuntimeError(f"{name} must be an integer") from exc
    if not minimum <= value <= maximum:
        raise RuntimeError(f"{name} must be between {minimum} and {maximum}")
    return value


def rate_limit_config() -> dict[str, int]:
    return {
        "window_seconds": _env_int("VETO_MCP_RATE_WINDOW_SECONDS", 60, minimum=1, maximum=3600),
        "max_calls_per_tool": _env_int("VETO_MCP_RATE_MAX_CALLS", 120, minimum=1, maximum=10000),
    }


def begin_public_request(tool: str, *, now: float | None = None) -> RequestContext:
    """Apply a conservative process-local abuse guard and mint a request id.

    This is intentionally dependency-free. Production infrastructure may additionally
    enforce per-IP / per-tenant limits at the gateway, but the application keeps a final
    fail-closed circuit breaker so accidental or abusive request storms cannot fan out
    unbounded expensive market/database work.
    """
    tool_name = str(tool).strip()
    if not tool_name:
        raise ValueError("tool is required")

    ts = time.monotonic() if now is None else float(now)
    config = rate_limit_config()
    cutoff = ts - config["window_seconds"]

    with _LOCK:
        bucket = _CALLS[tool_name]
        while bucket and bucket[0] <= cutoff:
            bucket.popleft()
        if len(bucket) >= config["max_calls_per_tool"]:
            raise PublicRateLimitExceeded(
                f"Temporary VETO MCP rate limit reached for {tool_name}; retry after the current window."
            )
        bucket.append(ts)

    return RequestContext(
        request_id=f"veto_{uuid.uuid4().hex}",
        tool=tool_name,
        started_monotonic=ts,
    )


def finish_public_request(context: RequestContext, payload: dict[str, Any], *, now: float | None = None) -> dict[str, Any]:
    """Attach non-secret observability metadata without changing domain results."""
    ts = time.monotonic() if now is None else float(now)
    latency_ms = max(0, int(round((ts - context.started_monotonic) * 1000)))
    result = dict(payload)
    result["_veto_request"] = {
        "request_id": context.request_id,
        "tool": context.tool,
        "latency_ms": latency_ms,
    }
    return result


def reset_rate_limits_for_tests() -> None:
    with _LOCK:
        _CALLS.clear()
