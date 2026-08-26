import unittest
from types import SimpleNamespace

from veto_intelligence.chatgpt_mcp_request_context import trusted_headers_from_mcp_context


class McpRequestContextTests(unittest.TestCase):
    def test_extracts_headers_from_request_context(self):
        ctx = SimpleNamespace(
            request_context=SimpleNamespace(
                request=SimpleNamespace(headers={"X-Veto-Principal": "abc", "X-Test": "1"})
            )
        )
        result = trusted_headers_from_mcp_context(ctx)
        self.assertEqual(result["X-Veto-Principal"], "abc")
        self.assertEqual(result["X-Test"], "1")

    def test_prefers_direct_context_headers_when_available(self):
        ctx = SimpleNamespace(headers={"x-direct": "yes"}, request_context=None)
        self.assertEqual(trusted_headers_from_mcp_context(ctx), {"x-direct": "yes"})

    def test_missing_http_context_is_public_safe(self):
        self.assertEqual(trusted_headers_from_mcp_context(SimpleNamespace()), {})


if __name__ == "__main__":
    unittest.main()
