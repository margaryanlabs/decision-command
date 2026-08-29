import unittest

from veto_intelligence.chatgpt_private_identity import PrivatePrincipal
from veto_intelligence.chatgpt_provider_connection_session import create_provider_onboarding_session, public_onboarding_payload


class ProviderOnboardingSessionTests(unittest.TestCase):
    def principal(self):
        return PrivatePrincipal("user-1", "tenant-1", ("portfolio:read",), 1, 9999999999)

    def test_session_uses_https_and_never_exposes_identity_fields(self):
        session = create_provider_onboarding_session(
            self.principal(), provider="BINANCE", ttl_seconds=600,
            signing_secret="x" * 40, base_url="https://connect.veto.example",
        )
        payload = public_onboarding_payload(session)
        text = repr(payload)
        self.assertTrue(payload["connect_url"].startswith("https://connect.veto.example/connect/binance?"))
        self.assertNotIn("user-1", text)
        self.assertNotIn("tenant-1", text)
        self.assertIn("Never paste", payload["boundary"])

    def test_non_https_base_url_rejected(self):
        with self.assertRaises(RuntimeError):
            create_provider_onboarding_session(
                self.principal(), provider="BYBIT", signing_secret="x" * 40,
                base_url="http://insecure.example",
            )

    def test_short_signing_secret_rejected(self):
        with self.assertRaises(RuntimeError):
            create_provider_onboarding_session(
                self.principal(), provider="BINANCE", signing_secret="short",
                base_url="https://connect.veto.example",
            )

    def test_ttl_is_bounded(self):
        with self.assertRaises(ValueError):
            create_provider_onboarding_session(
                self.principal(), provider="BINANCE", ttl_seconds=10,
                signing_secret="x" * 40, base_url="https://connect.veto.example",
            )


if __name__ == "__main__":
    unittest.main()
