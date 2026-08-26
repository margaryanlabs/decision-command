import base64
import unittest

from veto_intelligence.chatgpt_production_config import (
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
