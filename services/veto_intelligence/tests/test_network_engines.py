from __future__ import annotations

import unittest
from datetime import datetime, timedelta, timezone

from veto_intelligence.asset_modules import AssetModuleRegistry, ModuleState
from veto_intelligence.capital_flow_graph import (
    CapitalFlowObservation,
    CapitalNode,
    build_capital_flow_graph,
)
from veto_intelligence.decision_object import (
    Direction,
    ReconsiderationCondition,
    TradeProposal,
    TriggerOperator,
    build_structured_decision,
)
from veto_intelligence.performance import PerformanceRow, summarize_performance
from veto_intelligence.supply_engine import (
    SupplyEvent,
    SupplyEventType,
    assess_supply_risk,
)
from veto_intelligence.trigger_engine import evaluate_decision_triggers


class NetworkEngineTests(unittest.TestCase):
    def setUp(self) -> None:
        self.now = datetime(2026, 8, 14, 12, 0, tzinfo=timezone.utc)

    def test_asset_expansion_is_eligibility_gated(self) -> None:
        modules = AssetModuleRegistry().for_asset("SUI")
        self.assertEqual(len(modules), 1)
        self.assertEqual(modules[0].state, ModuleState.ELIGIBILITY_GATED)
        self.assertIn("unlock coverage", modules[0].admission_requirements)

    def test_unlock_risk_uses_circulating_supply_and_known_at(self) -> None:
        visible = SupplyEvent(
            "sui-unlock",
            "SUI",
            SupplyEventType.TOKEN_UNLOCK,
            self.now + timedelta(hours=72),
            480_000_000,
            10_000_000_000,
            "investors",
            "official",
            "schedule:1",
            0.9,
            self.now - timedelta(days=1),
            self.now - timedelta(days=30),
            "vesting-v1",
        )
        future_known = SupplyEvent(
            "hidden",
            "SUI",
            SupplyEventType.TOKEN_UNLOCK,
            self.now + timedelta(hours=48),
            1_000_000_000,
            10_000_000_000,
            None,
            "official",
            "schedule:2",
            1.0,
            self.now,
            self.now + timedelta(hours=1),
            "vesting-v1",
        )
        result = assess_supply_risk([visible, future_known], asset="SUI", decision_at=self.now)
        self.assertEqual(result.nearest_event_id, "sui-unlock")
        self.assertAlmostEqual(result.circulating_percent or 0, 4.8)
        self.assertEqual(result.severity, "HIGH")

    def test_capital_flow_graph_deduplicates_and_reports_coverage(self) -> None:
        rows = [
            CapitalFlowObservation(
                "stable-to-spot",
                CapitalNode.STABLECOINS,
                CapitalNode.CRYPTO_SPOT,
                1.2,
                100_000_000,
                self.now,
                "gateway",
                90,
                "flow:1",
            ),
            CapitalFlowObservation(
                "spot-to-perp",
                CapitalNode.CRYPTO_SPOT,
                CapitalNode.CRYPTO_DERIVATIVES,
                0.8,
                50_000_000,
                self.now,
                "gateway",
                80,
                "flow:2",
            ),
        ]
        snapshot = build_capital_flow_graph([*rows, rows[0]], observed_at=self.now)
        self.assertEqual(len(snapshot.edges), 2)
        self.assertEqual(snapshot.strongest_inflow, CapitalNode.CRYPTO_DERIVATIVES)
        self.assertGreater(snapshot.coverage, 0)

    def test_trigger_engine_requires_all_blocking_conditions(self) -> None:
        condition_a = ReconsiderationCondition(
            "funding",
            "funding_z",
            TriggerOperator.BETWEEN,
            (-1.0, 1.0),
            2.0,
            "funding normalizes",
            "feature_store",
            "funding-v1",
        )
        condition_b = ReconsiderationCondition(
            "spot",
            "spot_flow",
            TriggerOperator.GT,
            0.0,
            -0.2,
            "spot confirms",
            "feature_store",
            "spot-v1",
        )
        decision = build_structured_decision(
            proposal=TradeProposal("BTC-USDT:perpetual",Direction.LONG,100,95,110,1_000,10_000,"1h"),
            regime_probabilities={"TREND": 70, "CROWDING": 50},
            factors=[],hard_vetoes=[],review_reasons=["wait"],risks=[],counter_evidence=[],
            conditions=[condition_a,condition_b],admission_score=50,data_quality_status="GOOD",
            data_quality_score=90,model_agreement=80,sample_size=100,required_sample=100,
            feature_reliability=90,portfolio_limit_breached=False,event_risk={},
            execution_analysis={},portfolio_effect={},data_quality={"status":"GOOD"},
            model_version="v1",calculation_version="v1",evidence=[],now=self.now,
        )
        partial = evaluate_decision_triggers(decision,{"funding_z":0.2,"spot_flow":-0.1},now=self.now)
        complete = evaluate_decision_triggers(decision,{"funding_z":0.2,"spot_flow":0.1},now=self.now)
        self.assertEqual(partial.state,"PARTIAL_CHANGE")
        self.assertEqual(complete.state,"CONDITIONS_MET_RECALCULATE")

    def test_performance_suppresses_small_sample_and_causal_claims(self) -> None:
        small = [
            PerformanceRow(str(i),"BTC",None,"TREND","VETO",60,-10,5,20,"TRUE_VETO",False)
            for i in range(10)
        ]
        hidden = summarize_performance(small,minimum_sample=30)
        visible = summarize_performance(small*3,minimum_sample=30)
        self.assertFalse(hidden.available)
        self.assertIsNone(hidden.false_veto_rate)
        self.assertTrue(visible.available)
        self.assertIn("not causal",visible.caveat)


if __name__ == "__main__":
    unittest.main()
