from __future__ import annotations

import os
import unittest
from unittest.mock import patch

from veto_intelligence.institutional_feeds import _robust_impulse, fetch_fred_context


class InstitutionalFeedTests(unittest.IsolatedAsyncioTestCase):
    def test_impulse_requires_history_and_is_bounded(self):
        self.assertIsNone(_robust_impulse([1.0, 2.0, 3.0]))
        value = _robust_impulse([1.0, 1.1, 0.9, 1.05, 1.0, 30.0])
        self.assertIsNotNone(value)
        self.assertLessEqual(abs(value or 0.0), 6.0)

    async def test_missing_fred_key_is_missing_evidence_not_neutral(self):
        with patch.dict(os.environ, {}, clear=True):
            rows = await fetch_fred_context()
        self.assertEqual(rows, [])


if __name__ == "__main__":
    unittest.main()
