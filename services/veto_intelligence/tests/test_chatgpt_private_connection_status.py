import asyncio
import unittest

from veto_intelligence.chatgpt_private_connection_status import get_private_connection_status


class PrivateConnectionStatusTests(unittest.TestCase):
    def test_public_request_does_not_claim_private_connection(self):
        result = asyncio.run(get_private_connection_status({}))
        self.assertEqual(result["status"], "PUBLIC_ONLY")
        self.assertFalse(result["authenticated"])
        self.assertFalse(result["portfolio_connected"])
        self.assertFalse(result["private_pretrade_ready"])


if __name__ == "__main__":
    unittest.main()
