import base64
import unittest

from veto_intelligence.chatgpt_production_config import (
    validate_auth_gateway_config,
    validate_mcp_config,
    validate_onboarding_config,
    validate_provider_sync_config,
)


MASTER_KEY = base64.urlsafe_b64encode(b"k" * 32).decode()


class ProductionConfigTests(unittest.TestCase):
    def test_mcp_requires_database_and_strong_private_secrets(self):
        result = validate_mcp_config({"VETO_MCP_PATH": "/mcp"})
        self.assertFalse(result.ready)
        self.assertIn("VETO_DB_URL is required", result.errors)
        self.assertTrue(any("VETO_TRUSTED_GATEWAY_SHARED_SECRET" in error for error in result.errors))

    def test_mcp_valid_config(self):
        result = validate_mcp_config({
            "VETO_DB_URL": "postgres://example",
            "VETO_PRIVATE_PRINCIPAL_SIGNING_SECRET": "x" * 40,
            "VETO_TRUSTED_GATEWAY_SHARED_SECRET": "g" * 40,
            "VETO_MCP_PATH": "/mcp",
            "VETO_ENV": "production",
        })
        self.assertTrue(result.ready)

    def test_mcp_gateway_secret_must_be_independent(self):
        shared = "x" * 40
        result = validate_mcp_config({
            "VETO_DB_URL": "postgres://example",
            "VETO_PRIVATE_PRINCIPAL_SIGNING_SECRET": shared,
            "VETO_TRUSTED_GATEWAY_SHARED_SECRET": shared,
            "VETO_MCP_PATH": "/mcp",
        })
        self.assertFalse(result.ready)
        self.assertTrue(any("must differ" in error for error in result.errors))

    def test_mcp_rejects_noncanonical_path(self):
        result = validate_mcp_config({
            "VETO_DB_URL": "postgres://example",
            "VETO_PRIVATE_PRINCIPAL_SIGNING_SECRET": "x" * 40,
            "VETO_TRUSTED_GATEWAY_SHARED_SECRET": "g" * 40,
            "VETO_MCP_PATH": "/custom",
        })
        self.assertFalse(result.ready)
        self.assertTrue(any("must be /mcp" in error for error in result.errors))

    def test_auth_gateway_accepts_fixed_tenant_and_private_railway_upstream(self):
        result = validate_auth_gateway_config({
            "VETO_OIDC_ISSUER": "https://issuer.example",
            "VETO_OIDC_AUDIENCE": "veto-api",
            "VETO_MCP_UPSTREAM_URL": "http://veto-mcp.railway.internal:8000",
            "VETO_PRIVATE_PRINCIPAL_SIGNING_SECRET": "p" * 40,
            "VETO_TRUSTED_GATEWAY_SHARED_SECRET": "g" * 40,
            "VETO_OIDC_TENANT_MODE": "fixed",
            "VETO_OIDC_FIXED_TENANT_ID": "consumer",
            "VETO_ENV": "production",
        })
        self.assertTrue(result.ready)

    def test_auth_gateway_rejects_public_plaintext_upstream(self):
        result = validate_auth_gateway_config({
            "VETO_OIDC_ISSUER": "https://issuer.example",
            "VETO_OIDC_AUDIENCE": "veto-api",
            "VETO_MCP_UPSTREAM_URL": "http://public.example",
            "VETO_PRIVATE_PRINCIPAL_SIGNING_SECRET": "p" * 40,
            "VETO_TRUSTED_GATEWAY_SHARED_SECRET": "g" * 40,
            "VETO_OIDC_TENANT_MODE": "fixed",
            "VETO_OIDC_FIXED_TENANT_ID": "consumer",
        })
        self.assertFalse(result.ready)
        self.assertTrue(any("Railway private networking" in error for error in result.errors))

    def test_auth_gateway_fixed_mode_requires_tenant(self):
        result = validate_auth_gateway_config({
            "VETO_OIDC_ISSUER": "https://issuer.example",
            "VETO_OIDC_AUDIENCE": "veto-api",
            "VETO_MCP_UPSTREAM_URL": "https://internal.example",
            "VETO_PRIVATE_PRINCIPAL_SIGNING_SECRET": "p" * 40,
            "VETO_TRUSTED_GATEWAY_SHARED_SECRET": "g" * 40,
            "VETO_OIDC_TENANT_MODE": "fixed",
        })
        self.assertFalse(result.ready)
        self.assertTrue(any("VETO_OIDC_FIXED_TENANT_ID" in error for error in result.errors))

    def test_onboarding_requires_https_and_credential_master_key(self):
        result = validate_onboarding_config({
            "VETO_DB_URL": "postgres://example",
            "VETO_PROVIDER_ONBOARDING_SIGNING_SECRET": "x" * 40,
            "VETO_PROVIDER_ONBOARDING_BASE_URL": "http://bad.test",
        })
        self.assertFalse(result.ready)
        self.assertTrue(any("https://" in error for error in result.errors))
        self.assertIn("VETO_PROVIDER_CREDENTIAL_MASTER_KEY is required", result.errors)

    def test_onboarding_accepts_valid_encrypted_credential_config(self):
        result = validate_onboarding_config({
            "VETO_DB_URL": "postgres://example",
            "VETO_PROVIDER_ONBOARDING_SIGNING_SECRET": "x" * 40,
            "VETO_PROVIDER_ONBOARDING_BASE_URL": "https://connect.example",
            "VETO_PROVIDER_CREDENTIAL_MASTER_KEY": MASTER_KEY,
            "VETO_PROVIDER_CREDENTIAL_KEY_VERSION": "v1",
        })
        self.assertTrue(result.ready)

    def test_master_key_must_decode_to_32_bytes(self):
        result = validate_provider_sync_config({
            "VETO_DB_URL": "postgres://example",
            "VETO_PROVIDER_CREDENTIAL_MASTER_KEY": base64.urlsafe_b64encode(b"short").decode(),
            "VETO_PROVIDER_SYNC_INTERVAL_SECONDS": "60",
        })
        self.assertFalse(result.ready)
        self.assertTrue(any("exactly 32 bytes" in error for error in result.errors))

    def test_provider_sync_interval_is_bounded(self):
        result = validate_provider_sync_config({
            "VETO_DB_URL": "postgres://example",
            "VETO_PROVIDER_CREDENTIAL_MASTER_KEY": MASTER_KEY,
            "VETO_PROVIDER_SYNC_INTERVAL_SECONDS": "2",
        })
        self.assertFalse(result.ready)
        self.assertTrue(any("between 15 and 3600" in error for error in result.errors))


if __name__ == "__main__":
    unittest.main()
