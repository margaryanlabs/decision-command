from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Mapping

import httpx


class ExternalInferenceError(RuntimeError):
    pass


@dataclass(frozen=True, slots=True)
class ExternalInferenceResponse:
    provider: str
    model_version: str
    payload: Mapping[str, Any]


async def call_external_inference(
    *,
    provider: str,
    endpoint: str,
    payload: Mapping[str, Any],
    timeout_seconds: float = 8.0,
    bearer_token: str | None = None,
) -> ExternalInferenceResponse:
    """Call an isolated specialized-model service with a strict timeout.

    Provider failure never creates fallback trading evidence. Callers should omit
    the provider and allow multimodel evidence to become DEGRADED/INSUFFICIENT.
    Optional bearer authentication keeps expensive inference endpoints private from
    unauthenticated internet traffic without coupling provider credentials to VETO.
    """
    if not provider.strip() or not endpoint.strip():
        raise ValueError("provider and endpoint are required")
    if timeout_seconds <= 0:
        raise ValueError("timeout_seconds must be positive")

    headers = {"accept": "application/json"}
    token = (bearer_token or "").strip()
    if token:
        headers["authorization"] = f"Bearer {token}"

    try:
        async with httpx.AsyncClient(timeout=timeout_seconds) as client:
            response = await client.post(endpoint, json=dict(payload), headers=headers)
            response.raise_for_status()
            decoded = response.json()
    except httpx.HTTPStatusError as exc:
        raise ExternalInferenceError(
            f"{provider} inference failed: HTTP {exc.response.status_code}"
        ) from exc
    except (httpx.HTTPError, ValueError) as exc:
        raise ExternalInferenceError(
            f"{provider} inference failed: {type(exc).__name__}"
        ) from exc

    if not isinstance(decoded, dict):
        raise ExternalInferenceError(f"{provider} inference response must be an object")
    model_version = str(decoded.get("model_version") or "").strip()
    if not model_version:
        raise ExternalInferenceError(f"{provider} inference response missing model_version")
    return ExternalInferenceResponse(
        provider=provider.strip().upper(),
        model_version=model_version,
        payload=decoded,
    )
