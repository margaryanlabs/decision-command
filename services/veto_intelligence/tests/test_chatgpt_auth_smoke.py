import os
import unittest
from unittest.mock import patch

from veto_intelligence.chatgpt_auth_smoke import _https, _mcp_initialize_payload


class AuthSmokeTests(unittest.TestCase):
    def test_https_requires_absolute_https_url(self):
        with patch.dict(os.environ, {"VETO_TEST_URL": "http://unsafe.example"}, clear=False):
            with self.assertRaises(RuntimeError):
                _https("VETO_TEST_URL")

    def test_initialize_payload_is_bounded_and_identifiable(self):
        payload = _mcp_initialize_payload()
        self.assertEqual(payload["jsonrpc"], "2.0")
        self.assertEqual(payload["method"], "initialize")
        self.assertEqual(payload["params"]["clientInfo"]["name"], "veto-auth-smoke")
        self.assertIn("protocolVersion", payload["params"])


if __name__ == "__main__":
    unittest.main()
