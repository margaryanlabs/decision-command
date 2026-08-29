import unittest

from veto_intelligence.chatgpt_gateway_identity import map_verified_oauth_claims, sign_veto_private_principal
from veto_intelligence.chatgpt_private_identity import PrivateIdentityError, verify_private_principal


class GatewayIdentityTests(unittest.TestCase):
    def claims(self):
        return {
            "iss": "https://auth.example",
            "aud": ["veto-gateway", "other"],
            "sub": "user-123",
            "tenant_id": "tenant-abc",
            "scope": "openid portfolio:read admin:write",
            "iat": 1000,
            "exp": 1600,
        }

    def test_maps_only_allowed_private_scope(self):
        identity = map_verified_oauth_claims(
            self.claims(), expected_issuer="https://auth.example", expected_audience="veto-gateway", now=1100
        )
        self.assertEqual(identity.subject, "user-123")
        self.assertEqual(identity.tenant_id, "tenant-abc")
        self.assertEqual(identity.scopes, ("portfolio:read",))

    def test_fixed_tenant_mode_does_not_require_custom_claim(self):
        claims = self.claims()
        claims.pop("tenant_id")
        identity = map_verified_oauth_claims(
            claims,
            expected_issuer="https://auth.example",
            expected_audience="veto-gateway",
            tenant_mode="fixed",
            fixed_tenant_id="consumer",
            now=1100,
        )
        self.assertEqual(identity.tenant_id, "consumer")
        self.assertEqual(identity.subject, "user-123")

    def test_fixed_tenant_mode_requires_server_value(self):
        with self.assertRaises(PrivateIdentityError):
            map_verified_oauth_claims(
                self.claims(),
                expected_issuer="https://auth.example",
                expected_audience="veto-gateway",
                tenant_mode="fixed",
                fixed_tenant_id=None,
                now=1100,
            )

    def test_wrong_issuer_or_audience_fails_closed(self):
        with self.assertRaises(PrivateIdentityError):
            map_verified_oauth_claims(self.claims(), expected_issuer="https://evil.example", expected_audience="veto-gateway", now=1100)
        with self.assertRaises(PrivateIdentityError):
            map_verified_oauth_claims(self.claims(), expected_issuer="https://auth.example", expected_audience="missing", now=1100)

    def test_signed_principal_is_short_lived_and_verifiable(self):
        identity = map_verified_oauth_claims(
            self.claims(), expected_issuer="https://auth.example", expected_audience="veto-gateway", now=1100
        )
        secret = "p" * 40
        envelope, signature, principal = sign_veto_private_principal(identity, signing_secret=secret, lifetime_seconds=300, now=1100)
        verified = verify_private_principal(envelope, signature, signing_secret=secret, now=1100)
        self.assertEqual(verified.subject, "user-123")
        self.assertEqual(verified.expires_at, 1400)
        self.assertEqual(principal.scopes, ("portfolio:read",))

    def test_principal_never_outlives_upstream_oauth_token(self):
        claims = self.claims()
        claims["exp"] = 1150
        identity = map_verified_oauth_claims(claims, expected_issuer="https://auth.example", expected_audience="veto-gateway", now=1100)
        _, _, principal = sign_veto_private_principal(identity, signing_secret="p" * 40, lifetime_seconds=300, now=1100)
        self.assertEqual(principal.expires_at, 1150)


if __name__ == "__main__":
    unittest.main()
