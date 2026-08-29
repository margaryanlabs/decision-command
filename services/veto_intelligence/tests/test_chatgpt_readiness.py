from __future__ import annotations

import unittest

from veto_intelligence.chatgpt_readiness import assess_capabilities


class ChatGPTReadinessTests(unittest.TestCase):
    def test_public_ready_without_private_state(self):
        result = assess_capabilities(
            {
                "canonical_evidence": True,
                "market_admission": True,
                "regime": True,
                "data_quality": True,
                "time_integrity": True,
                "portfolio": False,
                "execution": False,
            }
        )
        self.assertTrue(result.ready_for_market_level)
        self.assertTrue(result.ready_for_canonical_public)
        self.assertFalse(result.ready_for_private_pretrade)
        self.assertEqual(result.missing_public, ())
        self.assertEqual(set(result.missing_private), {"portfolio", "execution"})

    def test_missing_canonical_snapshot_blocks_canonical_public(self):
        result = assess_capabilities(
            {
                "canonical_evidence": False,
                "market_admission": True,
                "regime": True,
                "data_quality": True,
                "time_integrity": True,
            }
        )
        self.assertTrue(result.ready_for_market_level)
        self.assertFalse(result.ready_for_canonical_public)
        self.assertIn("canonical_evidence", result.missing_public)

    def test_missing_regime_blocks_canonical_public(self):
        result = assess_capabilities(
            {
                "canonical_evidence": True,
                "market_admission": True,
                "regime": False,
                "data_quality": True,
                "time_integrity": True,
            }
        )
        self.assertTrue(result.ready_for_market_level)
        self.assertFalse(result.ready_for_canonical_public)
        self.assertIn("regime", result.missing_public)

    def test_missing_admission_blocks_market_level(self):
        result = assess_capabilities(
            {
                "canonical_evidence": True,
                "market_admission": False,
                "regime": True,
                "data_quality": True,
                "time_integrity": True,
            }
        )
        self.assertFalse(result.ready_for_market_level)
        self.assertFalse(result.ready_for_canonical_public)


if __name__ == "__main__":
    unittest.main()
