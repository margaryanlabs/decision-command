import unittest

from veto_intelligence.provider_activation import (
    RuntimeFeedState,
    RuntimeProviderState,
    build_activation_report,
    offline_provider_activation,
)


class ProviderActivationTests(unittest.TestCase):
    def test_offline_registry_has_no_decision_active_provider(self):
        report = offline_provider_activation()
        self.assertEqual(report.active_for_decision, ())
        self.assertGreater(len(report.blocked), 0)

    def test_decision_active_requires_connection_freshness_and_rights(self):
        report = build_activation_report((
            RuntimeProviderState(
                "bybit",
                RuntimeFeedState.DECISION_ACTIVE,
                credentials_or_env_ready=True,
                connected=True,
                freshness_ok=True,
                historical_coverage_ok=True,
                storage_rights_ok=True,
                decision_active=True,
            ),
        ))
        self.assertEqual(report.active_for_decision, ("bybit",))
        self.assertEqual(report.blocked, ())

    def test_stale_decision_provider_is_blocked(self):
        report = build_activation_report((
            RuntimeProviderState(
                "bybit",
                RuntimeFeedState.DECISION_ACTIVE,
                credentials_or_env_ready=True,
                connected=True,
                freshness_ok=False,
                storage_rights_ok=True,
                decision_active=True,
            ),
        ))
        self.assertEqual(report.active_for_decision, ())
        self.assertIn("bybit:DECISION_USES_STALE_PROVIDER", report.blocked)

    def test_fresh_without_connection_is_inconsistent(self):
        report = build_activation_report((
            RuntimeProviderState(
                "binance",
                RuntimeFeedState.FRESH,
                credentials_or_env_ready=True,
                connected=False,
                freshness_ok=True,
            ),
        ))
        self.assertIn("binance:FRESH_WITHOUT_CONNECTION", report.blocked)

    def test_unknown_provider_fails_closed(self):
        with self.assertRaises(KeyError):
            build_activation_report((RuntimeProviderState("unknown", RuntimeFeedState.CODE_ONLY),))


if __name__ == "__main__":
    unittest.main()
