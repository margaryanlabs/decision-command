import os
import unittest
from unittest.mock import patch

from veto_intelligence.chatgpt_mcp_http_server import _allowed_origins, _positive_int, app


class ChatGptMcpHttpServerTests(unittest.TestCase):
    def test_public_routes_exist_before_mcp_mount(self):
        paths = [getattr(route, "path", None) for route in app.routes]
        self.assertIn("/healthz", paths)
        self.assertIn("/readyz", paths)
        self.assertIn("/.well-known/veto-domain-verification", paths)
        self.assertIn("", paths)
        self.assertLess(paths.index("/healthz"), paths.index(""))
        self.assertLess(paths.index("/readyz"), paths.index(""))
        self.assertLess(paths.index("/.well-known/veto-domain-verification"), paths.index(""))

    def test_positive_int_rejects_out_of_bounds(self):
        with patch.dict(os.environ, {"VETO_TEST_LIMIT": "0"}, clear=False):
            with self.assertRaises(RuntimeError):
                _positive_int("VETO_TEST_LIMIT", 10, 1, 100)

    def test_allowed_origins_require_https(self):
        with patch.dict(os.environ, {"VETO_MCP_ALLOWED_ORIGINS": "http://unsafe.example"}, clear=False):
            with self.assertRaises(RuntimeError):
                _allowed_origins()

    def test_allowed_origins_normalize_trailing_slash(self):
        with patch.dict(
            os.environ,
            {"VETO_MCP_ALLOWED_ORIGINS": "https://chatgpt.com/, https://example.com"},
            clear=False,
        ):
            self.assertEqual(_allowed_origins(), frozenset({"https://chatgpt.com", "https://example.com"}))


if __name__ == "__main__":
    unittest.main()
