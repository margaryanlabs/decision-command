import base64
import hashlib
import hmac
import json
import unittest

from veto_intelligence.chatgpt_private_identity import (
    PRIVATE_IDENTITY_VERSION,
    PrivateIdentityError,
    verify_private_principal,
)


def envelope(payload):
    raw = json.dumps(payload, separators=(",", ":"), sort_keys=True).encode("utf-8")
    return base64.urlsafe_b64encode(raw).decode("ascii").rstrip("=")


def signature(value, secret):
    return hmac.new(secret.encode("utf-8"), value.encode("ascii"), hashlib.sha256).hexdigest()


class PrivateIdentityTests(unittest.TestCase):
    def setUp(self):
        self.secret = "s" * 48
        self.now = 2_000_000_000
        self.payload = {
            "version": PRIVATE_IDENTITY_VERSION,
            "subject": "oauth-user-123",
            "tenant_id": "tenant-a",
            "scopes": ["portfolio:read", "decision-memory:read"],
            "issued_at": self.now - 10,
            "expires_at": self.now + 600,
        }

    def test_valid_signed_principal(self):
        value = envelope(self.payload)
        principal = verify_private_principal(value, signature(value, self.secret), signing_secret=self.secret, now=self.now)
        self.assertEqual(principal.subject, "oauth-user-123")
        self.assertEqual(principal.tenant_id, "tenant-a")
        principal.require_scope("portfolio:read")

    def test_rejects_tampered_payload(self):
        value = envelope(self.payload)
        sig = signature(value, self.secret)
        altered = dict(self.payload)
        altered["tenant_id"] = "tenant-b"
        with self.assertRaises(PrivateIdentityError):
            verify_private_principal(envelope(altered), sig, signing_secret=self.secret, now=self.now)

    def test_rejects_expired_principal(self):
        expired = dict(self.payload)
        expired["issued_at"] = self.now - 1000
        expired["expires_at"] = self.now - 500
        value = envelope(expired)
        with self.assertRaises(PrivateIdentityError):
            verify_private_principal(value, signature(value, self.secret), signing_secret=self.secret, now=self.now)

    def test_rejects_weak_signing_secret(self):
        value = envelope(self.payload)
        with self.assertRaises(PrivateIdentityError):
            verify_private_principal(value, signature(value, "weak"), signing_secret="weak", now=self.now)

    def test_missing_scope_fails_closed(self):
        value = envelope(self.payload)
        principal = verify_private_principal(value, signature(value, self.secret), signing_secret=self.secret, now=self.now)
        with self.assertRaises(PrivateIdentityError):
            principal.require_scope("portfolio:write")


if __name__ == "__main__":
    unittest.main()
