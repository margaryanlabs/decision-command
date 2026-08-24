import unittest

from veto_intelligence.environment_contract import EnvironmentTier, validate_environment


class EnvironmentContractTests(unittest.TestCase):
    def test_local_requires_only_runtime_identity(self):
        result = validate_environment(
            {"VETO_RUNTIME_ENV": "local"},
            tier=EnvironmentTier.LOCAL,
        )
        self.assertTrue(result.valid)

    def test_shadow_requires_clickhouse_and_worker_lease(self):
        result = validate_environment(
            {"VETO_RUNTIME_ENV": "shadow", "VETO_EXECUTION_MODE": "SHADOW"},
            tier=EnvironmentTier.SHADOW,
        )
        self.assertFalse(result.valid)
        self.assertIn("VETO_CLICKHOUSE_URL", result.missing)
        self.assertIn("VETO_WORKER_LEASE_KEY", result.missing)

    def test_browser_secret_exposure_is_rejected(self):
        result = validate_environment(
            {"VETO_RUNTIME_ENV": "local"},
            tier=EnvironmentTier.LOCAL,
            browser_exposed_names=("VETO_SUPABASE_SERVICE_ROLE_KEY",),
        )
        self.assertFalse(result.valid)
        self.assertIn("VETO_SUPABASE_SERVICE_ROLE_KEY", result.forbidden)

    def test_live_canary_requires_exact_execution_mode(self):
        env = {
            "VETO_RUNTIME_ENV": "production",
            "VETO_EXECUTION_MODE": "ASSISTED",
            "VETO_SUPABASE_URL": "x",
            "VETO_SUPABASE_SERVICE_ROLE_KEY": "x",
            "VETO_CLICKHOUSE_URL": "x",
            "VETO_CLICKHOUSE_USER": "x",
            "VETO_CLICKHOUSE_PASSWORD": "x",
            "VETO_WORKER_LEASE_KEY": "x",
            "VETO_BYBIT_CREDENTIAL_REF": "vault://bybit/main",
        }
        result = validate_environment(env, tier=EnvironmentTier.LIVE_CANARY)
        self.assertFalse(result.valid)
        self.assertIn("VETO_EXECUTION_MODE_MISMATCH", result.forbidden)


if __name__ == "__main__":
    unittest.main()
