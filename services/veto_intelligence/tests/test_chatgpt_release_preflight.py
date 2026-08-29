import os
import unittest
from unittest.mock import patch

from veto_intelligence.chatgpt_release_preflight import _config_checks, run_release_preflight


class ReleasePreflightTests(unittest.IsolatedAsyncioTestCase):
    def test_config_checks_fail_closed_without_required_env(self):
        with patch.dict(os.environ, {}, clear=True):
            checks = _config_checks()
        self.assertEqual(len(checks), 4)
        self.assertTrue(any(not item.ok for item in checks))
        self.assertIn("config:auth-gateway", {item.name for item in checks})

    async def test_live_smoke_can_be_explicitly_skipped(self):
        with patch.dict(os.environ, {}, clear=True):
            checks = await run_release_preflight(include_live_smoke=False)
        self.assertEqual(len(checks), 4)
        self.assertFalse(any(item.name.startswith("live:") for item in checks))

    async def test_live_smoke_requires_gateway_and_issuer(self):
        with patch.dict(os.environ, {}, clear=True):
            checks = await run_release_preflight(include_live_smoke=True)
        live = [item for item in checks if item.name == "live:smoke"]
        self.assertEqual(len(live), 1)
        self.assertFalse(live[0].ok)


if __name__ == "__main__":
    unittest.main()
