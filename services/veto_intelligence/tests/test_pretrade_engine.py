from __future__ import annotations

import unittest
from datetime import datetime, timezone

from veto_intelligence.admission import AdmissionContext
from veto_intelligence.decision_object import DecisionState, Direction, TradeProposal
from veto_intelligence.event_risk import EventRiskAssessment, EventSeverity
from veto_intelligence.portfolio_risk import PortfolioImpact
from veto_intelligence.pretrade_engine import (
    PreTradeEvidence,
    analyze_pretrade,
)
from veto_intelligence.regime import RegimeSnapshot


def context(**overrides) -> AdmissionContext:
    values = dict(
        data_quality="GOOD",
        data_quality_score=94.0,
        venue_health_score=92.0,
        time_integrity_score=96.0,
        spread_bps=1.2,
        expected_slippage_bps=1.4,
        venue_dislocation_bps=0.6,
        liquidity_vacuum_z=-0.4,
        volatility_shock_z=0.3,
        order_flow_imbalance=0.42,
        microprice_edge_bps=2.8,
        depth_imbalance=0.31,
        liquidation_skew=0.18,
        funding_z=0.2,
        oi_shock_z=0.8,
        basis_z=0.1,
        macro_impulse_z=0.8,
        dollar_impulse_z=-0.4,
        real_yield_impulse_z=-0.3,
        financial_conditions_z=-0.2,
        institutional_positioning_z=0.4,
        flow_impulse_z=0.7,
        scheduled_event_risk=0.12,
        geopolitical_event_risk=0.10,
        event_confidence=0.85,
        portfolio_risk_pct=0.7,
        portfolio_drawdown_pct=1.5,
        concentration_pct=12.0,
        correlated_exposure_pct=21.0,
        duplicate_exposure=False,
        forecast_edge_bps=16.0,
        model_confidence=0.90,
        calibration_error=0.08,
        evidence_age_seconds=2.0,
    )
    values.update(overrides)
    return AdmissionContext(**values)


class PreTradeEngineTests(unittest.TestCase):
    def setUp(self) -> None:
        now = datetime(2026, 8, 14, 12, 0, tzinfo=timezone.utc)
        self.proposal = TradeProposal(
            "BTC-USDT:perpetual",
            Direction.LONG,
            100,
            95,
            110,
            1_000,
            10_000,
            "1h",
        )
        self.regime = RegimeSnapshot(
            "TREND",
            {"TREND": 72, "CROWDING": 55},
            {"TREND": 1.2, "CROWDING": 0.8},
            80,
            now,
        )
        features = {
            "order_flow_imbalance": 0.42,
            "microprice_edge_bps": 2.8,
            "depth_imbalance": 0.31,
            "funding_z": 0.2,
            "oi_shock_z": 0.8,
            "basis_z": 0.1,
            "spot_flow_confirmation": 0.4,
        }
        self.evidence = PreTradeEvidence(
            features,
            {key: f"{key}-v1" for key in features},
            {key: 90 for key in features},
            {key: (f"raw:{key}:1",) for key in features},
            200,
            100,
            85,
        )

    def test_good_trade_returns_auditable_enter_object(self) -> None:
        decision = analyze_pretrade(
            proposal=self.proposal,
            admission_context=context(),
            regime=self.regime,
            evidence=self.evidence,
        )
        self.assertEqual(decision.decision, DecisionState.ENTER)
        self.assertEqual(len(decision.factor_scores), 7)
        self.assertTrue(all(row.feature_version for row in decision.factor_scores))
        self.assertTrue(all("lineage" in row for row in decision.evidence))
        self.assertNotIn("probability", decision.confidence.label.lower())

    def test_invalid_data_returns_unavailable_and_recovery_trigger(self) -> None:
        decision = analyze_pretrade(
            proposal=self.proposal,
            admission_context=context(data_quality="INVALID", data_quality_score=20),
            regime=self.regime,
            evidence=self.evidence,
        )
        self.assertEqual(decision.decision, DecisionState.UNAVAILABLE)
        self.assertIn(
            "data-quality-recovered",
            {row.condition_id for row in decision.reconsideration_conditions},
        )

    def test_event_wait_is_machine_evaluable(self) -> None:
        event = EventRiskAssessment(
            EventSeverity.HIGH,
            "cpi",
            34,
            True,
            True,
            ("US CPI: 34m, HIGH",),
            ("official:calendar",),
        )
        decision = analyze_pretrade(
            proposal=self.proposal,
            admission_context=context(scheduled_event_risk=0.95, event_confidence=0.95),
            regime=self.regime,
            evidence=self.evidence,
            event=event,
        )
        self.assertEqual(decision.decision, DecisionState.VETO)
        condition = next(
            row
            for row in decision.reconsideration_conditions
            if row.condition_id == "event-window-cleared"
        )
        self.assertFalse(condition.evaluate(condition.current_value))
        self.assertTrue(condition.evaluate(0.2))

    def test_existing_position_can_reduce_or_exit(self) -> None:
        existing = TradeProposal(
            **{
                **{field: getattr(self.proposal, field) for field in self.proposal.__dataclass_fields__},
                "existing_position": True,
            }
        )
        portfolio = PortfolioImpact(
            1.0,
            2.5,
            0.9,
            {"crypto_beta": 0.5},
            True,
            ("breaches leverage",),
        )
        reduced = analyze_pretrade(
            proposal=existing,
            admission_context=context(),
            regime=self.regime,
            evidence=self.evidence,
            portfolio=portfolio,
        )
        exited = analyze_pretrade(
            proposal=existing,
            admission_context=context(),
            regime=self.regime,
            evidence=self.evidence,
            thesis_invalidated=True,
        )
        self.assertEqual(reduced.decision, DecisionState.REDUCE)
        self.assertEqual(exited.decision, DecisionState.EXIT)


if __name__ == "__main__":
    unittest.main()
