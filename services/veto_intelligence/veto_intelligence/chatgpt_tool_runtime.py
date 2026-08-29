from __future__ import annotations

import inspect
from collections.abc import Awaitable, Callable
from typing import Any, TypeVar

from .chatgpt_public_guard import PublicRateLimitExceeded, begin_public_request, finish_public_request

T = TypeVar("T")


def _unavailable_payload(reason: str) -> dict[str, Any]:
    return {
        "status": "DECISION_UNAVAILABLE",
        "reason": reason,
        "boundary": "No unsupported market claim or trade recommendation was generated.",
    }


async def run_guarded_tool(
    tool: str,
    operation: Callable[[], T | Awaitable[T]],
    *,
    expected_errors: tuple[type[Exception], ...] = (ValueError,),
) -> dict[str, Any]:
    """Run one public MCP operation behind a request id and process-local circuit breaker.

    Expected domain/evidence errors are converted to fail-closed DECISION_UNAVAILABLE
    payloads. Unexpected exceptions intentionally propagate so production error telemetry
    can observe real defects instead of silently presenting them as evidence gaps.
    """
    try:
        context = begin_public_request(tool)
    except PublicRateLimitExceeded as exc:
        return _unavailable_payload(str(exc))

    try:
        result = operation()
        if inspect.isawaitable(result):
            result = await result
        if not isinstance(result, dict):
            raise TypeError(f"{tool} must return a dict payload")
        payload = result
    except expected_errors as exc:
        payload = _unavailable_payload(str(exc))

    return finish_public_request(context, payload)
