import base64
import hashlib
import hmac
import json
import time
import unittest

from veto_intelligence.chatgpt_private_identity import PrivateIdentityError
from veto_intelligence.chatgpt_private_request_auth import (
    PRIVATE_PRINCIPAL_HEADER,
    PRIVATE_SIGNATURE_HEADER,
    principal_from_trusted_headers,
    private_auth_status,
)


def envelope(secret: str):
    now = int(time.time())
    payload = {
        "version": "veto-private-principal-v1",
        "subject": "user-1",
        "tenant_id": "tenant-1",
        "scopes": ["portfolio:read"],
        "issued_at": now,
        "expires_at": now + 300,
    }
    raw = json.dumps(payload, separators=(",", ":"), sort_keys=True).encode()
    encoded = base64.urlsafe_b64encode(raw).decode().rstrip("=")
    signature = hmac.new(secret.encode(), encoded.encode(), hashlib.sha256).hexdigest()
    return encoded, signature


class PrivateRequestAuthTests(unittest.TestCase):
    def test_missing_headers_stays_public(self):
        self.assertIsNone(principal_from_trusted_headers({}, signing_secret="x" * 32))

    def test_valid_signed_headers_yield_principal(self):
        secret = "s" * 40
        token, signature = envelope(secret)
        principal = principal_from_trusted_headers(
            {PRIVATE_PRINCIPAL_HEADER.upper(): token, PRIVATE_SIGNATURE_HEADER: signature},
            signing_secret=secret,
        )
        self.assertEqual(principal.subject, "user-1")
        self.assertIn("portfolio:read", principal.scopes)

    def test_partial_headers_fail_closed(self):
        with self.assertRaises(PrivateIdentityError):
            principal_from_trusted_headers({PRIVATE_PRINCIPAL_HEADER: "abc"}, signing_secret="x" * 32)

    def test_tampered_signature_fails_closed(self):
        secret = "s" * 40
        token, _ = envelope(secret)
        with self.assertRaises(PrivateIdentityError):
            principal_from_trusted_headers(
                {PRIVATE_PRINCIPAL_HEADER: token, PRIVATE_SIGNATURE_HEADER: "0" * 64},
                signing_secret=secret,
            )

    def test_status_does_not_expose_owner_or_tenant(self):
        secret = "s" * 40
        token, signature = envelope(secret)
        status = private_auth_status(
            {PRIVATE_PRINCIPAL_HEADER: token, PRIVATE_SIGNATURE_HEADER: signature},
            signing_secret=secret,
        )
        self.assertEqual(status["status"], "AUTHENTICATED")
        self.assertNotIn("subject", status)
        self.assertNotIn("tenant_id", status)


if __name__ == "__main__":
    unittest.main()
