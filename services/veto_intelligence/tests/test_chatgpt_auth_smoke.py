import json
import os
import unittest
from unittest.mock import patch

import httpx

from veto_intelligence.chatgpt_auth_smoke import (
    _extract_json_rpc,
    _https,
    _mcp_initialize_payload,
    _rpc,
    _structured_content,
)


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

    def test_notification_rpc_has_no_id(self):
        payload = _rpc("notifications/initialized", request_id=None)
        self.assertNotIn("id", payload)

    def test_extracts_json_rpc_from_sse(self):
        response = httpx.Response(
            200,
            headers={"content-type": "text/event-stream"},
            text='event: message\ndata: {"jsonrpc":"2.0","id":1,"result":{"ok":true}}\n\n',
        )
        payload = _extract_json_rpc(response)
        self.assertTrue(payload["result"]["ok"])

    def test_structured_content_prefers_native_object(self):
        result = {"structuredContent": {"status": "PUBLIC_ONLY"}}
        self.assertEqual(_structured_content(result)["status"], "PUBLIC_ONLY")

    def test_structured_content_accepts_json_text_fallback(self):
        result = {"content": [{"type": "text", "text": json.dumps({"status": "AUTHENTICATED"})}]}
        self.assertEqual(_structured_content(result)["status"], "AUTHENTICATED")


if __name__ == "__main__":
    unittest.main()
