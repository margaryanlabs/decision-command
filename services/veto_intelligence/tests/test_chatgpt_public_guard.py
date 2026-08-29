import os
import unittest
from unittest.mock import patch

from veto_intelligence.chatgpt_public_guard import (
    PublicRateLimitExceeded,
    begin_public_request,
    finish_public_request,
    rate_limit_config,
    reset_rate_limits_for_tests,
)


class PublicGuardTests(unittest.TestCase):
    def setUp(self):
        reset_rate_limits_for_tests()

    def test_default_rate_limit_config(self):
        with patch.dict(os.environ, {}, clear=True):
            self.assertEqual(
                rate_limit_config(),
                {"window_seconds": 60, "max_calls_per_tool": 120},
            )

    def test_request_metadata_has_id_tool_and_latency(self):
        with patch.dict(os.environ, {}, clear=True):
            ctx = begin_public_request("get_market_state", now=100.0)
            result = finish_public_request(ctx, {"status": "OK"}, now=100.125)
        self.assertEqual(result["status"], "OK")
        self.assertEqual(result["_veto_request"]["tool"], "get_market_state")
        self.assertTrue(result["_veto_request"]["request_id"].startswith("veto_"))
        self.assertEqual(result["_veto_request"]["latency_ms"], 125)

    def test_rate_limit_fails_closed_per_tool(self):
        with patch.dict(
            os.environ,
            {"VETO_MCP_RATE_WINDOW_SECONDS": "60", "VETO_MCP_RATE_MAX_CALLS": "2"},
            clear=True,
        ):
            begin_public_request("scan_opportunities", now=10.0)
            begin_public_request("scan_opportunities", now=11.0)
            with self.assertRaises(PublicRateLimitExceeded):
                begin_public_request("scan_opportunities", now=12.0)
            begin_public_request("get_market_state", now=12.0)

    def test_rate_window_expires_old_calls(self):
        with patch.dict(
            os.environ,
            {"VETO_MCP_RATE_WINDOW_SECONDS": "10", "VETO_MCP_RATE_MAX_CALLS": "1"},
            clear=True,
        ):
            begin_public_request("deep", now=1.0)
            begin_public_request("deep", now=12.0)


if __name__ == "__main__":
    unittest.main()
