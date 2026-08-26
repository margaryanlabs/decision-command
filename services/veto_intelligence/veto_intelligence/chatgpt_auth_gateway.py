from __future__ import annotations

import json
import os
import time
from typing import Any
from urllib.parse import urlparse

import httpx
from cryptography.hazmat.primitives.asymmetric import rsa
from jwt import PyJWKClient, decode as jwt_decode
from starlette.applications import Starlette
from starlette.requests import Request
from starlette.responses import JSONResponse, Response
from starlette.routing import Route

from .chatgpt_gateway_identity import map_verified_oauth_claims, sign_veto_private_principal


def _required(name: str) -> str:
    value = os.getenv(name, "").strip()
    if not value:
        raise RuntimeError(f"{name} is required")
    return value


def _https_url(name: str) -> str:
    value = _required(name).rstrip("/")
    parsed = urlparse(value)
    if parsed.scheme != "https" or not parsed.netloc:
        raise RuntimeError(f"{name} must be an HTTPS URL")
    return value


def _bearer(request: Request) -> str:
    value = request.headers.get("authorization", "")
    scheme, _, token = value.partition(" ")
    if scheme.lower() != "bearer" or not token.strip() or len(token) > 16384:
        raise ValueError("valid bearer token required")
    return token.strip()


def _verified_claims(token: str) -> dict[str, Any]:
    issuer = _https_url("VETO_OIDC_ISSUER")
    audience = _required("VETO_OIDC_AUDIENCE")
    jwks_url = os.getenv("VETO_OIDC_JWKS_URL", "").strip() or f"{issuer}/.well-known/jwks.json"
    if urlparse(jwks_url).scheme != "https":
        raise RuntimeError("VETO_OIDC_JWKS_URL must be HTTPS")
    key = PyJWKClient(jwks_url, cache_keys=True, lifespan=300).get_signing_key_from_jwt(token).key
    return jwt_decode(
        token,
        key=key,
        algorithms=["RS256", "ES256"],
        audience=audience,
        issuer=issuer,
        options={"require": ["exp", "iat", "iss", "sub", "aud"]},
        leeway=30,
    )


async def health(_: Request) -> Response:
    return JSONResponse({"status": "ok", "service": "veto-auth-gateway"}, headers={"cache-control": "no-store"})


async def ready(_: Request) -> Response:
    try:
        _https_url("VETO_OIDC_ISSUER")
        _required("VETO_OIDC_AUDIENCE")
        _https_url("VETO_MCP_UPSTREAM_URL")
        principal = _required("VETO_PRIVATE_PRINCIPAL_SIGNING_SECRET")
        gateway = _required("VETO_TRUSTED_GATEWAY_SHARED_SECRET")
        if len(principal) < 32 or len(gateway) < 32 or principal == gateway:
            raise RuntimeError("gateway secrets must be distinct and at least 32 characters")
    except RuntimeError as exc:
        return JSONResponse({"status": "NOT_READY", "error": str(exc)}, status_code=503)
    return JSONResponse({"status": "READY", "service": "veto-auth-gateway"})


async def proxy_mcp(request: Request) -> Response:
    try:
        token = _bearer(request)
        claims = _verified_claims(token)
        identity = map_verified_oauth_claims(
            claims,
            expected_issuer=_https_url("VETO_OIDC_ISSUER"),
            expected_audience=_required("VETO_OIDC_AUDIENCE"),
            tenant_claim=os.getenv("VETO_OIDC_TENANT_CLAIM", "tenant_id"),
            scopes_claim=os.getenv("VETO_OIDC_SCOPES_CLAIM", "scope"),
        )
        principal, signature, _ = sign_veto_private_principal(identity)
    except Exception:
        return JSONResponse({"error": "authentication_failed"}, status_code=401, headers={"cache-control": "no-store"})

    upstream = _https_url("VETO_MCP_UPSTREAM_URL") + "/mcp"
    body = await request.body()
    if len(body) > 1_048_576:
        return JSONResponse({"error": "request_too_large"}, status_code=413)
    headers = {
        "content-type": request.headers.get("content-type", "application/json"),
        "accept": request.headers.get("accept", "application/json, text/event-stream"),
        "x-veto-principal": principal,
        "x-veto-principal-signature": signature,
        "x-veto-gateway-secret": _required("VETO_TRUSTED_GATEWAY_SHARED_SECRET"),
    }
    session_id = request.headers.get("mcp-session-id")
    if session_id:
        headers["mcp-session-id"] = session_id[:512]
    async with httpx.AsyncClient(timeout=httpx.Timeout(35.0, connect=5.0), follow_redirects=False) as client:
        response = await client.request(request.method, upstream, content=body, headers=headers)
    passthrough = {k: v for k, v in response.headers.items() if k.lower() in {"content-type", "mcp-session-id", "retry-after"}}
    passthrough["cache-control"] = "no-store"
    return Response(response.content, status_code=response.status_code, headers=passthrough)


app = Starlette(debug=False, routes=[
    Route("/healthz", health, methods=["GET"]),
    Route("/readyz", ready, methods=["GET"]),
    Route("/mcp", proxy_mcp, methods=["GET", "POST", "DELETE"]),
])


def main() -> None:
    import uvicorn
    uvicorn.run(app, host=os.getenv("VETO_AUTH_GATEWAY_HOST", "0.0.0.0"), port=int(os.getenv("PORT", "8000")), access_log=False)
