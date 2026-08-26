import unittest

from veto_intelligence.chatgpt_production_config import (
    validate_mcp_config,
    validate_onboarding_config,
    validate_provider_sync_config,
)


class ProductionConfigTests(unittest.TestCase):
    def test_mcp_requires_database_and_strong_principal_secret(self):
        result = validate_mcp_config({"VETO_MCP_PATH": "/mcp"})
        self.assertFalse(result.ready)
        self.assertIn("VETO_DB_URL is required", result.errors)

    def test_mcp_valid_config(self):
        result = validate_mcp_config({
            "VETO_DB_URL": "postgres://example",
            "VETO_PRIVATE_PRINCIPAL_SIGNING_SECRET": "x" * 40,
            "VETO_MCP_PATH": "/mcp",
            "VETO_ENV": "production",
        })
        self.assertTrue(result.ready)

    def test_mcp_rejects_noncanonical_path(self):
        result = validate_mcp_config({
            "VETO_DB_URL": "postgres://example",
            "VETO_PRIVATE_PRINCIPAL_SIGNING_SECRET": "x" * 40,
            "VETO_MCP_PATH": "/custom",
        })
        self.assertFalse(result.ready)
        self.assertTrue(any("must be /mcp" in error for error in result.errors))

    def test_onboarding_requires_https_and_secret_directory(self):
        result = validate_onboarding_config({
            "VETO_DB_URL": "postgres://example",
            "VETO_PROVIDER_ONBOARDING_SIGNING_SECRET": "x" * 40,
            "VETO_PROVIDER_ONBOARDING_BASE_URL": "http://bad.test",
        })
        self.assertFalse(result.ready)
        self.assertTrue(any("https://" in error for error in result.errors))
        self.assertIn("VETO_PROVIDER_CREDENTIAL_DIR is required", result.errors)

    def test_colocated_onboarding_validates_sync_interval(self):
        result = validate_onboarding_config({
            "VETO_DB_URL": "postgres://example",
            "VETO_PROVIDER_ONBOARDING_SIGNING_SECRET": "x" * 40,
            "VETO_PROVIDER_ONBOARDING_BASE_URL": "https://connect.example",
            "VETO_PROVIDER_CREDENTIAL_DIR": "/tmp/veto-secrets",
            "VETO_PROVIDER_SYNC_IN_ONBOARDING": "true",
            "VETO_PROVIDER_SYNC_INTERVAL_SECONDS": "2",
        })
        self.assertFalse(result.ready)
        self.assertTrue(any("between 15 and 3600" in error for error in result.errors))

    def test_railway_volume_path_must_match_credential_dir(self):
        result = validate_onboarding_config({
            "VETO_DB_URL": "postgres://example",
            "VETO_PROVIDER_ONBOARDING_SIGNING_SECRET": "x" * 40,
            "VETO_PROVIDER_ONBOARDING_BASE_URL": "https://connect.example",
            "VETO_PROVIDER_CREDENTIAL_DIR": "/run/veto-provider-secrets",
            "RAILWAY_VOLUME_MOUNT_PATH": "/data",
            "VETO_PROVIDER_SYNC_IN_ONBOARDING": "true",
        })
        self.assertFalse(result.ready)
        self.assertTrue(any("RAILWAY_VOLUME_MOUNT_PATH" in error for error in result.errors))

    def test_provider_sync_interval_is_bounded(self):
        result = validate_provider_sync_config({
            "VETO_DB_URL": "postgres://example",
            "VETO_PROVIDER_CREDENTIAL_DIR": "/tmp/veto-secrets",
            "VETO_PROVIDER_SYNC_INTERVAL_SECONDS": "2",
        })
        self.assertFalse(result.ready)
        self.assertTrue(any("between 15 and 3600" in error for error in result.errors))


if __name__ == "__main__":
    unittest.main()
