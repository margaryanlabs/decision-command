import os
import unittest
from unittest.mock import patch

from veto_intelligence.chatgpt_provider_sync_scheduler import sync_interval_seconds


class ProviderSyncSchedulerTests(unittest.TestCase):
    def test_default_interval(self):
        with patch.dict(os.environ, {}, clear=True):
            self.assertEqual(sync_interval_seconds(), 60)

    def test_custom_interval(self):
        with patch.dict(os.environ, {"VETO_PROVIDER_SYNC_INTERVAL_SECONDS": "120"}, clear=True):
            self.assertEqual(sync_interval_seconds(), 120)

    def test_too_fast_interval_fails_closed(self):
        with patch.dict(os.environ, {"VETO_PROVIDER_SYNC_INTERVAL_SECONDS": "5"}, clear=True):
            with self.assertRaises(RuntimeError):
                sync_interval_seconds()

    def test_invalid_interval_fails_closed(self):
        with patch.dict(os.environ, {"VETO_PROVIDER_SYNC_INTERVAL_SECONDS": "oops"}, clear=True):
            with self.assertRaises(RuntimeError):
                sync_interval_seconds()


if __name__ == "__main__":
    unittest.main()
