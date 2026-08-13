from __future__ import annotations

import unittest
from datetime import datetime, timedelta, timezone

from veto_intelligence.capital_regime import classify_capital_regime
from veto_intelligence.decision_object import (
    DecisionState,
    Direction,
    FactorContribution,
    ReconsiderationCondition,
    TradeProposal,
    TriggerOperator,
    build_structured_decision,
    decision_is_stale,
    decompose_confidence,
    evaluate_reconsideration_conditions,
    select_decision_state,
)
from veto_intelligence.regime import classify_regimes


class DecisionIntelligenceCoreTests(unittest.TestCase):
    def setUp(self) -> None:
        self.proposal = TradeProposal(
            instrument_id="BTC-USDT:perpetual",
            direction=Direction.LONG,
            entry=100.0,
            stop=95.0,
            target=110.0,
            position_size=10_000.0,
            account_size=100_000.0,
            horizon="1h",
        )

    def test_invalid_data_is_unavailable_not_confident_veto(self) -> None:
        state = select_decision_state(
            proposal=self.proposal,
            data_quality_status="INVALID",
            hard_vetoes=["stale book"],
            review_reasons=[],
            admission_score=99,
            portfolio_limit_breached=False,
        )
        self.assertEqual(state, DecisionState.UNAVAILABLE)

    def test_confidence_is_bounded_by_weakest_critical_component(self) -> None:
        confidence = decompose_confidence(
            data_quality=20,
            model_agreement=95,
            sample_size=1_000,
            required_sample=100,
            regime_certainty=90,
            feature_reliability=90,
        )
        self.assertLessEqual(confidence.overall, 48)
        self.assertEqual(confidence.label, "LOW")

    def test_trigger_conditions_are_machine_evaluable(self) -> None:
        conditions = [
            ReconsiderationCondition(
                "funding-normalized",
                "funding_z",
                TriggerOperator.BETWEEN,
                (-1.0, 1.0),
                2.4,
                "Funding returns to its neutral band",
                "feature_store",
                "funding-z-v1",
            ),
            ReconsiderationCondition(
                "price-reclaim",
                "price",
                TriggerOperator.GT,
                105.0,
                100.0,
                "Price reclaims invalidation level",
                "normalized_market",
                "trigger-v1",
            ),
        ]
        result = evaluate_reconsideration_conditions(
            conditions, {"funding_z": 0.2, "price": 104.0}
        )
        self.assertTrue(result["funding-normalized"])
        self.assertFalse(result["price-reclaim"])

    def test_structured_decision_serializes_versions_and_expiration(self) -> None:
        now = datetime(2026, 8, 14, 12, 0, tzinfo=timezone.utc)
        decision = build_structured_decision(
            proposal=self.proposal,
            regime_probabilities={"TREND": 72, "CROWDING": 65},
            factors=[FactorContribution("structure", 12, "trend", "trend-v1", 90)],
            hard_vetoes=[],
            review_reasons=[],
            risks=["crowding"],
            counter_evidence=["spot demand weak"],
            conditions=[],
            admission_score=70,
            data_quality_status="GOOD",
            data_quality_score=90,
            model_agreement=80,
            sample_size=200,
            required_sample=100,
            feature_reliability=85,
            portfolio_limit_breached=False,
            event_risk={"severity": "LOW"},
            execution_analysis={"slippage_bps": 2.0},
            portfolio_effect={"crypto_beta_delta": 0.1},
            data_quality={"status": "GOOD"},
            model_version="decision-v1",
            calculation_version="decision-calc-v1",
            evidence=[],
            now=now,
        )
        payload = decision.to_dict()
        self.assertEqual(payload["decision"], "ENTER")
        self.assertEqual(payload["model_version"], "decision-v1")
        self.assertFalse(decision_is_stale(decision, now=now + timedelta(minutes=1)))
        self.assertTrue(decision_is_stale(decision, now=decision.expires_at))

    def test_market_and_capital_regimes_are_probabilistic(self) -> None:
        market = classify_regimes(
            {
                "order_flow_imbalance": 0.8,
                "microprice_edge_bps": 2.5,
                "volatility_shock_z": 3.0,
                "funding_z": 2.5,
                "oi_shock_z": 2.2,
                "data_quality_score": 90,
                "external_context_coverage": 80,
            }
        )
        capital = classify_capital_regime(
            {
                "btc": 1.5,
                "eth": 1.2,
                "sol": 1.8,
                "gold": -0.2,
                "dxy": -1.0,
                "treasuries": -0.5,
                "real_yields": -0.7,
                "nasdaq": 1.3,
                "spx": 1.0,
                "volatility": -1.2,
                "liquidity": 1.1,
                "stablecoin_exchange_flow": 0.8,
            }
        )
        self.assertGreater(market.probabilities["HIGH_VOLATILITY"], 80)
        self.assertGreater(market.probabilities["CROWDING"], 60)
        self.assertIn(capital.primary, capital.probabilities)
        self.assertGreater(capital.probabilities["RISK_ON"], capital.probabilities["RISK_OFF"])


if __name__ == "__main__":
    unittest.main()
