import hashlib
import hmac
import unittest

from veto_intelligence.chatgpt_private_identity import PrivatePrincipal
from veto_intelligence.chatgpt_provider_connection_session import create_provider_onboarding_session
from veto_intelligence.chatgpt_provider_onboarding_web import credential_form_html, validate_credential_submission, verify_onboarding_handoff


class ProviderOnboardingWebTests(unittest.TestCase):
    def setUp(self):
        self.secret = "s" * 40
        principal = PrivatePrincipal("owner-1", "tenant-1", ("portfolio:read",), 1, 9999999999)
        self.created = create_provider_onboarding_session(principal, provider="BINANCE", signing_secret=self.secret, base_url="https://connect.veto.test")
        query = self.created.connect_url.split("?", 1)[1]
        parts = dict(item.split("=", 1) for item in query.split("&"))
        from urllib.parse import unquote_plus
        self.session = unquote_plus(parts["session"])
        self.sig = unquote_plus(parts["sig"])

    def test_valid_handoff_recovers_owner_binding_server_side(self):
        verified = verify_onboarding_handoff(self.session, self.sig, signing_secret=self.secret, now=self.created.expires_at - 1)
        self.assertEqual(verified.provider, "BINANCE")
        self.assertEqual(verified.subject, "owner-1")
        self.assertEqual(verified.tenant_id, "tenant-1")

    def test_tampered_handoff_is_rejected(self):
        with self.assertRaises(ValueError):
            verify_onboarding_handoff(self.session + "x", self.sig, signing_secret=self.secret)

    def test_expired_handoff_is_rejected(self):
        with self.assertRaises(ValueError):
            verify_onboarding_handoff(self.session, self.sig, signing_secret=self.secret, now=self.created.expires_at)

    def test_form_never_embeds_identity_or_secret_values(self):
        page = credential_form_html("BYBIT")
        self.assertIn("READ ONLY", page)
        self.assertNotIn("tenant-1", page)
        self.assertNotIn("owner-1", page)
        self.assertNotIn(self.secret, page)

    def test_submission_validation(self):
        key, secret = validate_credential_submission({"api_key": "abcdefgh", "api_secret": "ijklmnop"})
        self.assertEqual(key, "abcdefgh")
        self.assertEqual(secret, "ijklmnop")
        with self.assertRaises(ValueError):
            validate_credential_submission({"api_key": "x", "api_secret": "y"})


if __name__ == "__main__":
    unittest.main()
