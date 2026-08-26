import unittest

from veto_intelligence.chatgpt_mcp_http_server import app


class ChatGptMcpHttpServerTests(unittest.TestCase):
    def test_health_and_readiness_routes_exist_before_mcp_mount(self):
        paths = [getattr(route, "path", None) for route in app.routes]
        self.assertIn("/healthz", paths)
        self.assertIn("/readyz", paths)
        self.assertIn("", paths)
        self.assertLess(paths.index("/healthz"), paths.index(""))
        self.assertLess(paths.index("/readyz"), paths.index(""))


if __name__ == "__main__":
    unittest.main()
