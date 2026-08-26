import unittest

from veto_intelligence.chatgpt_decision_card import (
    DECISION_CARD_HTML,
    DECISION_CARD_MIME,
    DECISION_CARD_URI,
    compact_decision_card_payload,
)


class DecisionCardTests(unittest.TestCase):
    def test_resource_contract(self):
        self.assertTrue(DECISION_CARD_URI.startswith("ui://"))
        self.assertEqual(DECISION_CARD_MIME, "text/html;profile=mcp-app")
        self.assertIn("VETO DECISION INTELLIGENCE", DECISION_CARD_HTML)
        self.assertIn("ui/notifications/tool-result", DECISION_CARD_HTML)
        self.assertIn("sendFollowUpMessage", DECISION_CARD_HTML)

    def test_compact_payload_keeps_only_bounded_card_evidence(self):
        decision = {
            "decision_id": "d1",
            "instrument_id": "BTC-USD",
            "proposal": {"direction": "LONG", "horizon": "1h"},
            "decision": "WAIT",
            "confidence": 0.78,
            "regime_probabilities": {"RISK_OFF": 0.7},
            "data_quality": {"score": 0.9},
            "counter_evidence": ["c1", "c2", "c3", "c4", "c5"],
            "risks": ["r1", "r2", "r3", "r4", "r5"],
            "factors": [{"factor": f"f{i}"} for i in range(6)],
            "reconsideration_conditions": [{"description": f"x{i}"} for i in range(6)],
            "created_at": "2026-08-26T00:00:00Z",
            "expires_at": "2026-08-26T01:00:00Z",
            "boundary": "read only",
            "private_blob": {"should": "not leak"},
        }
        payload = compact_decision_card_payload(decision)
        self.assertEqual(payload["decision"], "WAIT")
        self.assertEqual(len(payload["counter_evidence"]), 4)
        self.assertEqual(len(payload["risks"]), 4)
        self.assertEqual(len(payload["factors"]), 4)
        self.assertEqual(len(payload["reconsideration_conditions"]), 4)
        self.assertNotIn("private_blob", payload)


if __name__ == "__main__":
    unittest.main()
