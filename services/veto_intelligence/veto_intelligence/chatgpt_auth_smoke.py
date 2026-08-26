from __future__ import annotations

import asyncio
import json
import os
import sys
from dataclasses import dataclass
from typing import Any
from urllib.parse import urlparse

import httpx


@dataclass(frozen=True)
class SmokeResult:
    check: str
    ok: bool
    detail: str


def _https(name: str) -> str:
    value = os.getenv(name, "").strip().rstrip("/")
    parsed = urlparse(value)
    if parsed.scheme != "https" or not parsed.netloc:
        raise RuntimeError(f"{name} must be an absolute HTTPS URL")
    return value


def _mcp_initialize_payload() -> dict[str, Any]:
    return {
        "jsonrpc": "2.0",
        "id": 1,
        "method": "initialize",
        "params": {
            "protocolVersion": "2025-06-18",
            "capabilities": {},
            "clientInfo": {"name": "veto-auth-smoke", "version": "1"},
        },
    }


def _token_from_stdin() -> str | None:
    if sys.stdin.isatty():
        return None
    value = sys.stdin.read().strip()
    return value or None


async def run_smoke(*, access_token: str | None = None) -> tuple[SmokeResult, ...]:
    issuer = _https("VETO_OIDC_ISSUER")
    gateway = _https("VETO_SMOKE_GATEWAY_URL")
    results: list[SmokeResult] = []

    async with httpx.AsyncClient(timeout=httpx.Timeout(20.0, connect=5.0), follow_redirects=False) as client:
        try:
            response = await client.get(f"{issuer}/.well-known/openid-configuration", headers={"accept": "application/json"})
            response.raise_for_status()
            doc = response.json()
            discovered_issuer = str(doc.get("issuer") or "").rstrip("/") if isinstance(doc, dict) else ""
            jwks_uri = str(doc.get("jwks_uri") or "") if isinstance(doc, dict) else ""
            if discovered_issuer != issuer or urlparse(jwks_uri).scheme != "https":
                raise RuntimeError("discovery issuer/jwks_uri contract failed")
            results.append(SmokeResult("oidc_discovery", True, "issuer and HTTPS jwks_uri verified"))
        except Exception as exc:
            results.append(SmokeResult("oidc_discovery", False, str(exc)[:180]))
            return tuple(results)

        try:
            response = await client.get(f"{gateway}/readyz")
            payload = response.json()
            if response.status_code != 200 or payload.get("status") != "READY":
                raise RuntimeError(f"gateway not ready: HTTP {response.status_code}")
            results.append(SmokeResult("gateway_ready", True, "gateway reports READY"))
        except Exception as exc:
            results.append(SmokeResult("gateway_ready", False, str(exc)[:180]))
            return tuple(results)

        async def initialize(name: str, token: str | None) -> None:
            headers = {"content-type": "application/json", "accept": "application/json, text/event-stream"}
            if token:
                headers["authorization"] = f"Bearer {token}"
            response = await client.post(f"{gateway}/mcp", json=_mcp_initialize_payload(), headers=headers)
            if response.status_code >= 400:
                raise RuntimeError(f"MCP initialize returned HTTP {response.status_code}")
            content_type = response.headers.get("content-type", "")
            if "json" not in content_type and "text/event-stream" not in content_type:
                raise RuntimeError("MCP initialize returned unexpected content-type")
            results.append(SmokeResult(name, True, f"HTTP {response.status_code}; {content_type.split(';')[0]}"))

        try:
            await initialize("public_mcp_initialize", None)
        except Exception as exc:
            results.append(SmokeResult("public_mcp_initialize", False, str(exc)[:180]))

        if access_token:
            try:
                await initialize("authenticated_mcp_initialize", access_token)
            except Exception as exc:
                results.append(SmokeResult("authenticated_mcp_initialize", False, str(exc)[:180]))
        else:
            results.append(SmokeResult("authenticated_mcp_initialize", True, "SKIPPED: no token supplied on stdin"))

    return tuple(results)


def main() -> None:
    token = _token_from_stdin()
    try:
        results = asyncio.run(run_smoke(access_token=token))
    except Exception as exc:
        print(json.dumps({"status": "FAILED", "error": str(exc)[:200]}, separators=(",", ":")))
        raise SystemExit(2)

    payload = {
        "status": "PASS" if all(item.ok for item in results) else "FAIL",
        "checks": [{"check": item.check, "ok": item.ok, "detail": item.detail} for item in results],
    }
    print(json.dumps(payload, separators=(",", ":")))
    if payload["status"] != "PASS":
        raise SystemExit(1)


if __name__ == "__main__":
    main()
