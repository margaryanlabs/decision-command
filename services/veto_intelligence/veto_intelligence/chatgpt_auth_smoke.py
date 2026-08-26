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


def _rpc(method: str, params: dict[str, Any] | None = None, *, request_id: int | None = 1) -> dict[str, Any]:
    payload: dict[str, Any] = {"jsonrpc": "2.0", "method": method}
    if request_id is not None:
        payload["id"] = request_id
    if params is not None:
        payload["params"] = params
    return payload


def _mcp_initialize_payload() -> dict[str, Any]:
    return _rpc(
        "initialize",
        {
            "protocolVersion": "2025-06-18",
            "capabilities": {},
            "clientInfo": {"name": "veto-auth-smoke", "version": "1"},
        },
    )


def _token_from_stdin() -> str | None:
    if sys.stdin.isatty():
        return None
    value = sys.stdin.read().strip()
    return value or None


def _base_headers(token: str | None = None, session_id: str | None = None) -> dict[str, str]:
    headers = {
        "content-type": "application/json",
        "accept": "application/json, text/event-stream",
    }
    if token:
        headers["authorization"] = f"Bearer {token}"
    if session_id:
        headers["mcp-session-id"] = session_id
    return headers


def _extract_json_rpc(response: httpx.Response) -> dict[str, Any]:
    content_type = response.headers.get("content-type", "")
    if "application/json" in content_type:
        payload = response.json()
        if not isinstance(payload, dict):
            raise RuntimeError("MCP JSON response must be an object")
        return payload
    if "text/event-stream" in content_type:
        for line in response.text.splitlines():
            if line.startswith("data:"):
                raw = line[5:].strip()
                if not raw:
                    continue
                payload = json.loads(raw)
                if isinstance(payload, dict):
                    return payload
        raise RuntimeError("MCP event-stream contained no JSON-RPC data event")
    raise RuntimeError("MCP returned unexpected content-type")


async def _initialize_session(
    client: httpx.AsyncClient,
    gateway: str,
    *,
    token: str | None,
) -> tuple[str | None, dict[str, Any]]:
    response = await client.post(
        f"{gateway}/mcp",
        json=_mcp_initialize_payload(),
        headers=_base_headers(token),
    )
    if response.status_code >= 400:
        raise RuntimeError(f"MCP initialize returned HTTP {response.status_code}")
    payload = _extract_json_rpc(response)
    if payload.get("error"):
        raise RuntimeError("MCP initialize returned JSON-RPC error")
    result = payload.get("result")
    if not isinstance(result, dict):
        raise RuntimeError("MCP initialize returned no result object")
    session_id = response.headers.get("mcp-session-id")

    initialized = await client.post(
        f"{gateway}/mcp",
        json=_rpc("notifications/initialized", request_id=None),
        headers=_base_headers(token, session_id),
    )
    if initialized.status_code >= 400:
        raise RuntimeError(f"MCP initialized notification returned HTTP {initialized.status_code}")
    return session_id, result


async def _call_tool(
    client: httpx.AsyncClient,
    gateway: str,
    *,
    token: str | None,
    session_id: str | None,
    name: str,
    arguments: dict[str, Any] | None = None,
) -> dict[str, Any]:
    response = await client.post(
        f"{gateway}/mcp",
        json=_rpc("tools/call", {"name": name, "arguments": arguments or {}}, request_id=2),
        headers=_base_headers(token, session_id),
    )
    if response.status_code >= 400:
        raise RuntimeError(f"tool {name} returned HTTP {response.status_code}")
    payload = _extract_json_rpc(response)
    if payload.get("error"):
        raise RuntimeError(f"tool {name} returned JSON-RPC error")
    result = payload.get("result")
    if not isinstance(result, dict):
        raise RuntimeError(f"tool {name} returned no result object")
    return result


def _structured_content(result: dict[str, Any]) -> dict[str, Any]:
    structured = result.get("structuredContent")
    if isinstance(structured, dict):
        return structured
    for item in result.get("content") or []:
        if not isinstance(item, dict) or item.get("type") != "text":
            continue
        text = str(item.get("text") or "").strip()
        if not text:
            continue
        try:
            decoded = json.loads(text)
        except json.JSONDecodeError:
            continue
        if isinstance(decoded, dict):
            return decoded
    raise RuntimeError("MCP tool result contained no structured object")


async def run_smoke(*, access_token: str | None = None) -> tuple[SmokeResult, ...]:
    issuer = _https("VETO_OIDC_ISSUER")
    gateway = _https("VETO_SMOKE_GATEWAY_URL")
    results: list[SmokeResult] = []

    async with httpx.AsyncClient(timeout=httpx.Timeout(20.0, connect=5.0), follow_redirects=False) as client:
        try:
            response = await client.get(
                f"{issuer}/.well-known/openid-configuration",
                headers={"accept": "application/json"},
            )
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

        try:
            public_session, _ = await _initialize_session(client, gateway, token=None)
            results.append(SmokeResult("public_mcp_initialize", True, "public MCP session initialized"))
            public_status = _structured_content(
                await _call_tool(
                    client,
                    gateway,
                    token=None,
                    session_id=public_session,
                    name="get_private_connection_status",
                )
            )
            if public_status.get("status") not in {"PUBLIC_ONLY", "AUTH_REQUIRED"}:
                raise RuntimeError("public request unexpectedly crossed private identity boundary")
            results.append(SmokeResult("public_private_boundary", True, str(public_status.get("status"))))
        except Exception as exc:
            results.append(SmokeResult("public_mcp_initialize", False, str(exc)[:180]))

        if access_token:
            try:
                private_session, _ = await _initialize_session(client, gateway, token=access_token)
                results.append(SmokeResult("authenticated_mcp_initialize", True, "authenticated MCP session initialized"))
                private_status = _structured_content(
                    await _call_tool(
                        client,
                        gateway,
                        token=access_token,
                        session_id=private_session,
                        name="get_private_connection_status",
                    )
                )
                if private_status.get("status") not in {"AUTHENTICATED", "CONNECTED", "READY", "NO_CONNECTION"}:
                    raise RuntimeError(
                        "authenticated request did not reach the private identity boundary: "
                        + str(private_status.get("status"))
                    )
                results.append(
                    SmokeResult(
                        "authenticated_private_boundary",
                        True,
                        str(private_status.get("status")),
                    )
                )
            except Exception as exc:
                results.append(SmokeResult("authenticated_mcp_initialize", False, str(exc)[:180]))
        else:
            results.append(
                SmokeResult(
                    "authenticated_mcp_initialize",
                    True,
                    "SKIPPED: no token supplied on stdin",
                )
            )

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
        "checks": [
            {"check": item.check, "ok": item.ok, "detail": item.detail}
            for item in results
        ],
    }
    print(json.dumps(payload, separators=(",", ":")))
    if payload["status"] != "PASS":
        raise SystemExit(1)


if __name__ == "__main__":
    main()
