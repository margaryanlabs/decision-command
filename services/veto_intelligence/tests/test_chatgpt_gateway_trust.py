import unittest

from veto_intelligence.chatgpt_gateway_trust import GatewayTrustError, authorize_and_strip_gateway_headers


class GatewayTrustTests(unittest.TestCase):
    def setUp(self):
        self.secret = "g" * 40

    def test_public_request_passes_without_gateway_header(self):
        headers = [(b"content-type", b"application/json")]
        self.assertEqual(authorize_and_strip_gateway_headers(headers, shared_secret=self.secret), headers)

    def test_private_headers_without_gateway_auth_are_rejected(self):
        with self.assertRaises(GatewayTrustError):
            authorize_and_strip_gateway_headers(
                [(b"x-veto-principal", b"abc"), (b"x-veto-principal-signature", b"def")],
                shared_secret=self.secret,
            )

    def test_wrong_gateway_secret_is_rejected(self):
        with self.assertRaises(GatewayTrustError):
            authorize_and_strip_gateway_headers(
                [
                    (b"x-veto-principal", b"abc"),
                    (b"x-veto-principal-signature", b"def"),
                    (b"x-veto-gateway-secret", b"wrong"),
                ],
                shared_secret=self.secret,
            )

    def test_valid_gateway_auth_preserves_private_identity_but_strips_gateway_secret(self):
        result = authorize_and_strip_gateway_headers(
            [
                (b"x-veto-principal", b"abc"),
                (b"x-veto-principal-signature", b"def"),
                (b"x-veto-gateway-secret", self.secret.encode()),
            ],
            shared_secret=self.secret,
        )
        self.assertIn((b"x-veto-principal", b"abc"), result)
        self.assertIn((b"x-veto-principal-signature", b"def"), result)
        self.assertFalse(any(name.lower() == b"x-veto-gateway-secret" for name, _ in result))

    def test_gateway_header_on_public_request_is_rejected(self):
        with self.assertRaises(GatewayTrustError):
            authorize_and_strip_gateway_headers(
                [(b"x-veto-gateway-secret", self.secret.encode())],
                shared_secret=self.secret,
            )


if __name__ == "__main__":
    unittest.main()
