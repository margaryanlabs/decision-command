from __future__ import annotations

import asyncio
import os
from contextlib import asynccontextmanager
from typing import Any
from urllib.parse import urlparse

import httpx
import jwt
from jwt import PyJWKClient
from starlette.applications import Starlette
from starlette.requests import Request
from starlette.responses import JSONResponse, PlainTextResponse, Response, StreamingResponse
from starlette.routing import Route

from .chatgpt_gateway_identity import map_verified_oauth_claims, sign_veto_private_principal

_INTERNAL_REQUEST_HEADERS = {
    "authorization",
    "host",
    "content-length",
    "connection",
    "x-veto-principal",
    "x-veto-principal-signature",
    "x-veto-gateway-secret",
}
_HOP_BY_HOP_RESPONSE_HEADERS = {"content-length", "content-encoding", "transfer-encoding", "connection"}


def _required(name: str, minimum: int = 1) -> str:
    value = os.getenv(name, "").strip()
    if len(value) < minimum:
        raise RuntimeError(f"{name} is required")
    return value


def _https_url(name: str) -> str:
    value = _required(name).rstrip("/")
    parsed = urlparse(value)
    if parsed.scheme != "https" or not parsed.netloc:
        raise RuntimeError(f"{name} must be an absolute HTTPS URL")
    return value


def _upstream_url() -> str:
    value = _required("VETO_MCP_UPSTREAM_URL").rstrip("/")
    parsed = urlparse(value)
    if parsed.scheme not in {"http", "https"} or not parsed.netloc:
        raise RuntimeError("VETO_MCP_UPSTREAM_URL must be an absolute HTTP(S) URL")
    hostname = (parsed.hostname or "").lower()
    if parsed.scheme == "http" and not hostname.endswith(".railway.internal"):
        raise RuntimeError("plaintext MCP upstream is allowed only on Railway private networking")
    return value


def _bearer(request: Request) -> str | None:
    value = request.headers.get("authorization", "").strip()
    if not value:
        return None
    scheme, _, token = value.partition(" ")
    if scheme.lower() != "bearer" or not token.strip() or len(token) > 16384:
        raise ValueError("authorization must contain a valid Bearer token")
    return token.strip()


class OidcVerifier:
    def __init__(self) -> None:
        self.issuer = _https_url("VETO_OIDC_ISSUER")
        self.audience = _required("VETO_OIDC_AUDIENCE")
        self.jwks_url = os.getenv("VETO_OIDC_JWKS_URL", "").strip() or f"{self.issuer}/.well-known/jwks.json"
        parsed = urlparse(self.jwks_url)
        if parsed.scheme != "https" or not parsed.netloc:
            raise RuntimeError("VETO_OIDC_JWKS_URL must be an absolute HTTPS URL")
        self.tenant_claim = os.getenv("VETO_OIDC_TENANT_CLAIM", "tenant_id").strip() or "tenant_id"
        self.scopes_claim = os.getenv("VETO_OIDC_SCOPES_CLAIM", "scope").strip() or "scope"
        self.jwks = PyJWKClient(self.jwks_url, cache_keys=True, lifespan=300)

    def _verify_sync(self, token: str) -> dict[str, Any]:
        key = self.jwks.get_signing_key_from_jwt(token).key
        claims = jwt.decode(
            token,
            key=key,
            algorithms=["RS256", "ES256"],
            audience=self.audience,
            issuer=self.issuer,
            options={"require": ["exp", "iat", "iss", "sub", "aud"]},
            leeway=30,
        )
        if not isinstance(claims, dict):
            raise ValueError("OIDC claims must be an object")
        return claims

    async def verify(self, token: str) -> dict[str, Any]:
        return await asyncio.to_thread(self._verify_sync, token)


async def health(_: Request) -> Response:
    return PlainTextResponse("ok", headers={"cache-control": "no-store"})


async def ready(_: Request) -> Response:
    try:
        _https_url("VETO_OIDC_ISSUER")
        _required("VETO_OIDC_AUDIENCE")
        jwks = os.getenv("VETO_OIDC_JWKS_URL", "").strip()
        if jwks:
            parsed = urlparse(jwks)
            if parsed.scheme != "https" or not parsed.netloc:
                raise RuntimeError("VETO_OIDC_JWKS_URL must be an absolute HTTPS URL")
        _upstream_url()
        principal_secret = _required("VETO_PRIVATE_PRINCIPAL_SIGNING_SECRET", 32)
        gateway_secret = _required("VETO_TRUSTED_GATEWAY_SHARED_SECRET", 32)
        if principal_secret == gateway_secret:
            raise RuntimeError("gateway and principal signing secrets must differ")
    except RuntimeError as exc:
        return JSONResponse({"status": "NOT_READY", "errors": [str(exc)]}, status_code=503)
    return JSONResponse({"status": "READY", "service": "veto-auth-gateway"}, headers={"cache-control": "no-store"})


async def proxy_mcp(request: Request) -> Response:
    verifier: OidcVerifier = request.app.state.verifier
    client: httpx.AsyncClient = request.app.state.http
    try:
        token = _bearer(request)
        headers = {
            key: value
            for key, value in request.headers.items()
            if key.lower() not in _INTERNAL_REQUEST_HEADERS
        }

        # No bearer token is a valid public VETO request. Private identity exists only
        # after successful OIDC verification; callers cannot inject internal VETO headers.
        if token is not None:
            claims = await verifier.verify(token)
            identity = map_verified_oauth_claims(
                claims,
                expected_issuer=verifier.issuer,
                expected_audience=verifier.audience,
                tenant_claim=verifier.tenant_claim,
                scopes_claim=verifier.scopes_claim,
            )
            principal, signature, _ = sign_veto_private_principal(identity)
            headers["x-veto-principal"] = principal
            headers["x-veto-principal-signature"] = signature
            headers["x-veto-gateway-secret"] = _required("VETO_TRUSTED_GATEWAY_SHARED_SECRET", 32)

        body = await request.body()
        if len(body) > 1_048_576:
            return JSONResponse({"error": "request_too_large"}, status_code=413)

        upstream_request = client.build_request(
            request.method,
            _upstream_url() + "/mcp",
            content=body,
            headers=headers,
        )
        upstream_response = await client.send(upstream_request, stream=True)
        response_headers = {
            key: value
            for key, value in upstream_response.headers.items()
            if key.lower() not in _HOP_BY_HOP_RESPONSE_HEADERS
        }
        response_headers["cache-control"] = "no-store"

        async def stream():
            try:
                async for chunk in upstream_response.aiter_raw():
                    yield chunk
            finally:
                await upstream_response.aclose()

        return StreamingResponse(stream(), status_code=upstream_response.status_code, headers=response_headers)
    except (jwt.PyJWTError, ValueError):
        return JSONResponse({"error": "authentication_failed"}, status_code=401, headers={"cache-control": "no-store"})
    except Exception:
        return JSONResponse({"error": "gateway_unavailable"}, status_code=503, headers={"cache-control": "no-store"})


@asynccontextmanager
async def lifespan(app: Starlette):
    app.state.verifier = OidcVerifier()
    app.state.http = httpx.AsyncClient(
        timeout=httpx.Timeout(60.0, connect=10.0),
        follow_redirects=False,
    )
    try:
        yield
    finally:
        await app.state.http.aclose()


app = Starlette(
    debug=False,
    routes=[
        Route("/healthz", health, methods=["GET"]),
        Route("/readyz", ready, methods=["GET"]),
        Route("/mcp", proxy_mcp, methods=["GET", "POST", "DELETE"]),
    ],
    lifespan=lifespan,
)


def main() -> None:
    import uvicorn

    uvicorn.run(
        app,
        host=os.getenv("VETO_AUTH_GATEWAY_HOST", "0.0.0.0"),
        port=int(os.getenv("PORT", os.getenv("VETO_AUTH_GATEWAY_PORT", "8000"))),
        access_log=False,
        log_level=os.getenv("VETO_AUTH_GATEWAY_LOG_LEVEL", "info"),
    )


if __name__ == "__main__":
    main()
