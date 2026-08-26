from __future__ import annotations

import unittest

from veto_intelligence.chatgpt_trade import proposal_geometry


class ChatGPTTradeProposalTests(unittest.TestCase):
    def test_long_geometry(self):
        result = proposal_geometry("LONG", 100_000, 98_000, 104_000)
        self.assertEqual(result["risk_reward"], 2.0)
        self.assertEqual(result["risk_pct_from_entry"], 2.0)
        self.assertEqual(result["reward_pct_from_entry"], 4.0)

    def test_short_geometry(self):
        result = proposal_geometry("SHORT", 100_000, 102_000, 96_000)
        self.assertEqual(result["risk_reward"], 2.0)

    def test_invalid_long_is_rejected(self):
        with self.assertRaises(ValueError):
            proposal_geometry("LONG", 100_000, 101_000, 104_000)

    def test_invalid_direction_is_rejected(self):
        with self.assertRaises(ValueError):
            proposal_geometry("BUY", 100_000, 98_000, 104_000)


if __name__ == "__main__":
    unittest.main()
