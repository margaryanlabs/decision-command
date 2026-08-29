import os
import unittest
from types import SimpleNamespace
from unittest.mock import patch

import httpx
from starlette.requests import Request

from veto_intelligence.chatgpt_auth_gateway import OidcVerifier, _bearer, _https_url, _upstream_url, ready


def request(headers=None, *, verifier=None):
    raw = [(k.lower().encode(), v.encode()) for k, v in (headers or {}).items()]
    app = SimpleNamespace(state=SimpleNamespace())
    if verifier is not None:
        app.state.verifier = verifier
    return Request({"type": "http", "method": "POST", "path": "/mcp", "headers": raw, "app": app})


class AuthGatewayTests(unittest.IsolatedAsyncioTestCase):
    def test_missing_bearer_is_public_not_error(self):
        self.assertIsNone(_bearer(request()))
        self.assertEqual(_bearer(request({"authorization": "Bearer abc.def.ghi"})), "abc.def.ghi")

    def test_malformed_authorization_rejected(self):
        with self.assertRaises(ValueError):
            _bearer(request({"authorization": "Basic abc"}))

    def test_https_url_rejects_http(self):
        with patch.dict(os.environ, {"TEST_GATEWAY_URL": "http://unsafe.example"}, clear=False):
            with self.assertRaises(RuntimeError):
                _https_url("TEST_GATEWAY_URL")

    def test_upstream_allows_railway_private_http(self):
        with patch.dict(os.environ, {"VETO_MCP_UPSTREAM_URL": "http://veto-mcp.railway.internal:8000"}, clear=False):
            self.assertEqual(_upstream_url(), "http://veto-mcp.railway.internal:8000")

    def test_upstream_rejects_public_plaintext(self):
        with patch.dict(os.environ, {"VETO_MCP_UPSTREAM_URL": "http://public.example"}, clear=False):
            with self.assertRaises(RuntimeError):
                _upstream_url()

    async def test_oidc_discovery_uses_standard_jwks_uri(self):
        async def handler(request):
            self.assertEqual(str(request.url), "https://issuer.example/.well-known/openid-configuration")
            return httpx.Response(200, json={
                "issuer": "https://issuer.example",
                "jwks_uri": "https://issuer.example/oauth2/keys",
            })

        env = {
            "VETO_OIDC_ISSUER": "https://issuer.example",
            "VETO_OIDC_AUDIENCE": "veto",
            "VETO_OIDC_JWKS_URL": "",
        }
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
            with patch.dict(os.environ, env, clear=False):
                verifier = await OidcVerifier.create(client)
        self.assertEqual(verifier.jwks_url, "https://issuer.example/oauth2/keys")

    async def test_oidc_discovery_rejects_issuer_mismatch(self):
        async def handler(_request):
            return httpx.Response(200, json={
                "issuer": "https://evil.example",
                "jwks_uri": "https://issuer.example/keys",
            })

        env = {
            "VETO_OIDC_ISSUER": "https://issuer.example",
            "VETO_OIDC_AUDIENCE": "veto",
            "VETO_OIDC_JWKS_URL": "",
        }
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
            with patch.dict(os.environ, env, clear=False):
                with self.assertRaises(RuntimeError):
                    await OidcVerifier.create(client)

    async def test_ready_rejects_equal_secrets(self):
        env = {
            "VETO_OIDC_ISSUER": "https://issuer.example",
            "VETO_OIDC_AUDIENCE": "veto",
            "VETO_MCP_UPSTREAM_URL": "https://mcp.internal.example",
            "VETO_PRIVATE_PRINCIPAL_SIGNING_SECRET": "x" * 40,
            "VETO_TRUSTED_GATEWAY_SHARED_SECRET": "x" * 40,
        }
        verifier = SimpleNamespace(issuer="https://issuer.example")
        with patch.dict(os.environ, env, clear=False):
            response = await ready(request(verifier=verifier))
        self.assertEqual(response.status_code, 503)

    async def test_ready_accepts_distinct_secure_secrets(self):
        env = {
            "VETO_OIDC_ISSUER": "https://issuer.example",
            "VETO_OIDC_AUDIENCE": "veto",
            "VETO_MCP_UPSTREAM_URL": "http://veto-mcp.railway.internal:8000",
            "VETO_PRIVATE_PRINCIPAL_SIGNING_SECRET": "p" * 40,
            "VETO_TRUSTED_GATEWAY_SHARED_SECRET": "g" * 40,
        }
        verifier = SimpleNamespace(issuer="https://issuer.example")
        with patch.dict(os.environ, env, clear=False):
            response = await ready(request(verifier=verifier))
        self.assertEqual(response.status_code, 200)


if __name__ == "__main__":
    unittest.main()
