import os
import unittest
from unittest.mock import patch

from veto_intelligence.chatgpt_mcp_app import _runtime_port


class ChatGptMcpRuntimeTests(unittest.TestCase):
    def test_runtime_port_defaults_to_8000(self):
        with patch.dict(os.environ, {}, clear=True):
            self.assertEqual(_runtime_port(), 8000)

    def test_runtime_port_prefers_platform_port(self):
        with patch.dict(os.environ, {"PORT": "9123", "VETO_MCP_PORT": "8001"}, clear=True):
            self.assertEqual(_runtime_port(), 9123)

    def test_runtime_port_rejects_invalid_value(self):
        with patch.dict(os.environ, {"PORT": "not-a-port"}, clear=True):
            with self.assertRaises(RuntimeError):
                _runtime_port()

    def test_runtime_port_rejects_out_of_range_value(self):
        with patch.dict(os.environ, {"PORT": "70000"}, clear=True):
            with self.assertRaises(RuntimeError):
                _runtime_port()


if __name__ == "__main__":
    unittest.main()
