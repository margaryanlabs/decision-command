from __future__ import annotations

import os
import unittest
from unittest.mock import patch

from veto_intelligence.institutional_feeds import _headline_event_score, _robust_impulse, fetch_fred_context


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

    def test_headline_classifier_only_detects_explicit_high_impact_events(self):
        scored = _headline_event_score("Major exchange halts withdrawals after exchange hack")
        self.assertIsNotNone(scored)
        assert scored is not None
        self.assertGreaterEqual(scored[0], 0.8)
        self.assertEqual(scored[1], "crypto")

    def test_ordinary_market_commentary_does_not_create_event_risk(self):
        self.assertIsNone(_headline_event_score("Bitcoin gains 2% as traders watch resistance"))

    def test_systemic_event_has_priority_when_multiple_terms_match(self):
        scored = _headline_event_score("Sovereign default fears trigger emergency sanctions discussion")
        self.assertIsNotNone(scored)
        assert scored is not None
        self.assertEqual(scored[1], "systemic")
        self.assertGreater(scored[0], 0.9)


if __name__ == "__main__":
    unittest.main()
