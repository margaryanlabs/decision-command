from __future__ import annotations

import unittest

from veto_intelligence.chatgpt_thesis import stress_test_snapshot


class ChatGPTThesisStressTests(unittest.TestCase):
    def test_mixed_thesis_and_unverified_assumption(self):
        result = stress_test_snapshot(
            thesis="BTC long because funding is calm and flow is positive",
            direction="LONG",
            features={"funding_z": 0.4, "order_flow_imbalance": 0.3},
            feature_versions={"funding_z": "funding-z-v1", "order_flow_imbalance": "ofi-v1"},
            feature_quality={"funding_z": 91.0, "order_flow_imbalance": 90.0},
            assumptions=[
                {"label": "Funding is not crowded", "metric": "funding_z", "operator": "between", "threshold": [-1.0, 1.0], "weight": 2},
                {"label": "Order flow is positive", "metric": "order_flow_imbalance", "operator": ">", "threshold": 0.0, "weight": 2},
                {"label": "ETF flows stay positive", "metric": "etf_flow_z", "operator": ">", "threshold": 0.0, "weight": 3},
            ],
        )
        self.assertEqual(result["verdict"], "THESIS_SURVIVES")
        self.assertEqual(result["assumption_survival_score"], 100.0)
        self.assertEqual(result["unverified_assumptions"][0]["metric"], "etf_flow_z")
        self.assertIn("NOT probability", result["score_semantics"])

    def test_contradicted_thesis_is_rejected(self):
        result = stress_test_snapshot(
            thesis="Funding is calm",
            direction="LONG",
            features={"funding_z": 3.2},
            feature_versions={},
            feature_quality={},
            assumptions=[
                {"label": "Funding calm", "metric": "funding_z", "operator": "between", "threshold": [-1.0, 1.0]},
            ],
        )
        self.assertEqual(result["verdict"], "THESIS_REJECTED")
        self.assertEqual(result["strongest_challenges"][0]["status"], "CONTRADICTS")

    def test_no_verified_assumptions_never_creates_false_score(self):
        result = stress_test_snapshot(
            thesis="Narrative-only thesis",
            direction="NEUTRAL",
            features={},
            feature_versions={},
            feature_quality={},
            assumptions=[{"label": "Unknown claim", "metric": "unknown", "operator": ">", "threshold": 0}],
        )
        self.assertEqual(result["verdict"], "INSUFFICIENT_EVIDENCE")
        self.assertIsNone(result["assumption_survival_score"])


if __name__ == "__main__":
    unittest.main()
