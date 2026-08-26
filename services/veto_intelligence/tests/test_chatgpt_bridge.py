from __future__ import annotations

import unittest
from datetime import datetime, timedelta, timezone

from veto_intelligence.chatgpt_bridge import (
    CHATGPT_BRIDGE_VERSION,
    build_chatgpt_decision_brief,
    unavailable_result,
)
from veto_intelligence.decision_object import (
    ConfidenceDecomposition,
    Direction,
    ExpectedValueEstimate,
    FactorContribution,
    ReconsiderationCondition,
    StructuredDecision,
    TradeProposal,
    TriggerOperator,
    DecisionState,
)


class ChatGPTBridgeTests(unittest.TestCase):
    def _decision(self) -> StructuredDecision:
        now = datetime(2026, 8, 26, tzinfo=timezone.utc)
        return StructuredDecision(
            decision_id="decision-1",
            proposal=TradeProposal(
                instrument_id="BTC-USD",
                direction=Direction.LONG,
                entry=100_000,
                stop=98_000,
                target=104_000,
                position_size=10_000,
                account_size=100_000,
                horizon="1h",
            ),
            created_at=now,
            expires_at=now + timedelta(minutes=15),
            last_evaluated_at=now,
            regime_probabilities={"TREND": 70.0, "RANGE": 30.0},
            factor_scores=[
                FactorContribution("liquidity", 9.0, "healthy depth", "liq-v1", 94.0),
                FactorContribution("event-risk", -12.0, "event nearby", "event-v1", 90.0),
            ],
            decision=DecisionState.WAIT,
            confidence=ConfidenceDecomposition(72.0, 90.0, 80.0, 55.0, 75.0, 88.0, "MODERATE"),
            evidence=[{"source": "canonical-market"}],
            counter_evidence=["event risk remains elevated"],
            risks=["scheduled event inside horizon"],
            reconsideration_conditions=[
                ReconsiderationCondition(
                    "event-clear",
                    "event_risk_score",
                    TriggerOperator.LT,
                    30.0,
                    55.0,
                    "Re-evaluate after event risk normalizes",
                    "event-risk",
                    "event-v1",
                )
            ],
            event_risk={"score": 55},
            execution_analysis={"status": "OK"},
            portfolio_effect={"status": "OK"},
            data_quality={"status": "VALID", "score": 90},
            model_version="champion-v1",
            calculation_version="calc-v1",
            expected_value=ExpectedValueEstimate(
                expected_return_bps=22,
                expected_r=0.4,
                lower_bps=-18,
                upper_bps=61,
                sample_size=42,
                calibrated=True,
                fees_bps=2,
                slippage_bps=3,
                market_impact_bps=1,
                methodology_version="ev-v1",
            ),
        )

    def test_bridge_preserves_decision_truth(self):
        payload = build_chatgpt_decision_brief(self._decision()).to_dict()
        self.assertEqual(payload["decision"], "WAIT")
        self.assertEqual(payload["instrument_id"], "BTC-USD")
        self.assertEqual(payload["confidence"]["label"], "MODERATE")
        self.assertEqual(payload["top_factors"][0]["factor"], "event-risk")
        self.assertTrue(payload["expected_value"]["calibrated"])
        self.assertEqual(payload["versions"]["bridge"], CHATGPT_BRIDGE_VERSION)

    def test_unavailable_result_is_fail_closed(self):
        payload = unavailable_result("market evidence is stale")
        self.assertEqual(payload["status"], "DECISION_UNAVAILABLE")
        self.assertIn("stale", payload["reason"])
        self.assertNotIn("decision", payload)


if __name__ == "__main__":
    unittest.main()
