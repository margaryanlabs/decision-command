import asyncio
import os
import unittest
from unittest.mock import patch

from veto_intelligence.chatgpt_public_guard import reset_rate_limits_for_tests
from veto_intelligence.chatgpt_tool_runtime import run_guarded_tool


class GuardedToolRuntimeTests(unittest.TestCase):
    def setUp(self):
        reset_rate_limits_for_tests()

    def test_sync_payload_gets_request_metadata(self):
        with patch.dict(os.environ, {}, clear=True):
            result = asyncio.run(run_guarded_tool("sizing", lambda: {"status": "OK"}))
        self.assertEqual(result["status"], "OK")
        self.assertEqual(result["_veto_request"]["tool"], "sizing")
        self.assertTrue(result["_veto_request"]["request_id"].startswith("veto_"))

    def test_async_payload_gets_request_metadata(self):
        async def operation():
            return {"status": "OK", "value": 7}

        with patch.dict(os.environ, {}, clear=True):
            result = asyncio.run(run_guarded_tool("market", operation))
        self.assertEqual(result["value"], 7)
        self.assertEqual(result["_veto_request"]["tool"], "market")

    def test_expected_error_fails_closed(self):
        def operation():
            raise ValueError("bad user input")

        with patch.dict(os.environ, {}, clear=True):
            result = asyncio.run(run_guarded_tool("scenario", operation))
        self.assertEqual(result["status"], "DECISION_UNAVAILABLE")
        self.assertIn("bad user input", result["reason"])
        self.assertEqual(result["_veto_request"]["tool"], "scenario")

    def test_rate_limit_fails_closed(self):
        env = {"VETO_MCP_RATE_WINDOW_SECONDS": "60", "VETO_MCP_RATE_MAX_CALLS": "1"}
        with patch.dict(os.environ, env, clear=True):
            first = asyncio.run(run_guarded_tool("deep", lambda: {"status": "OK"}))
            second = asyncio.run(run_guarded_tool("deep", lambda: {"status": "OK"}))
        self.assertEqual(first["status"], "OK")
        self.assertEqual(second["status"], "DECISION_UNAVAILABLE")
        self.assertIn("rate limit", second["reason"].lower())

    def test_unexpected_error_propagates(self):
        def operation():
            raise RuntimeError("programming defect")

        with patch.dict(os.environ, {}, clear=True):
            with self.assertRaises(RuntimeError):
                asyncio.run(run_guarded_tool("market", operation))


if __name__ == "__main__":
    unittest.main()
