from __future__ import annotations

import unittest
from datetime import datetime, timezone

from veto_intelligence.admission import AdmissionContext
from veto_intelligence.feature_store import FeatureSnapshot, FeatureValue
from veto_intelligence.pretrade_snapshot_builder import (
    admission_context_from_feature_snapshot,
    build_public_pretrade_evidence,
)


class PublicPretradeSnapshotBuilderTests(unittest.TestCase):
    def _context(self) -> AdmissionContext:
        return AdmissionContext(
            data_quality="GOOD",
            data_quality_score=91.0,
            venue_health_score=88.0,
            time_integrity_score=94.0,
            spread_bps=1.2,
            expected_slippage_bps=0.5,
            venue_dislocation_bps=0.3,
            liquidity_vacuum_z=0.2,
            volatility_shock_z=0.4,
            order_flow_imbalance=0.35,
            microprice_edge_bps=2.1,
            depth_imbalance=0.25,
            liquidation_skew=0.1,
            funding_z=0.4,
            oi_shock_z=0.3,
            macro_impulse_z=0.2,
            dollar_impulse_z=-0.1,
            real_yield_impulse_z=-0.2,
            financial_conditions_z=-0.1,
            institutional_positioning_z=0.4,
            flow_impulse_z=0.3,
            scheduled_event_risk=0.1,
            geopolitical_event_risk=0.2,
            event_confidence=0.9,
            portfolio_observed=True,
            portfolio_risk_pct=7.0,
            portfolio_drawdown_pct=12.0,
            concentration_pct=81.0,
            correlated_exposure_pct=90.0,
            duplicate_exposure=True,
            forecast_edge_bps=7.5,
            model_confidence=0.76,
            calibration_error=0.12,
            evidence_age_seconds=1.5,
        )

    def test_private_portfolio_state_is_removed(self):
        public_ctx, evidence = build_public_pretrade_evidence(
            admission_context=self._context(),
            features={
                "spread_bps": 1.2,
                "order_flow_imbalance": 0.35,
                "funding_z": 0.4,
                "secret_private_balance": 999999,
            },
            source_venues=["bybit", "binance"],
            tactical_actions=["WAIT", "WAIT", "ENTER_LONG"],
        )
        self.assertFalse(public_ctx.portfolio_observed)
        self.assertEqual(public_ctx.portfolio_risk_pct, 0.0)
        self.assertEqual(public_ctx.portfolio_drawdown_pct, 0.0)
        self.assertEqual(public_ctx.concentration_pct, 0.0)
        self.assertEqual(public_ctx.correlated_exposure_pct, 0.0)
        self.assertFalse(public_ctx.duplicate_exposure)
        self.assertNotIn("secret_private_balance", evidence.features)

    def test_only_observed_public_features_are_copied(self):
        _, evidence = build_public_pretrade_evidence(
            admission_context=self._context(),
            features={"spread_bps": 1.2, "funding_z": 0.4},
            source_venues=["bybit"],
            tactical_actions=["WAIT", "WAIT"],
        )
        self.assertEqual(evidence.features["spread_bps"], 1.2)
        self.assertEqual(evidence.features["funding_z"], 0.4)
        self.assertNotIn("macro_impulse_z", evidence.features)
        self.assertEqual(evidence.model_agreement, 100.0)
        self.assertEqual(evidence.lineage["spread_bps"], ("venue:bybit",))

    def test_versioned_snapshot_reconstructs_market_only_admission(self):
        now = datetime.now(timezone.utc)
        values = {
            "data_quality_status": "GOOD",
            "data_quality_score": 93.0,
            "time_integrity_score": 95.0,
            "venue_health_score": 90.0,
            "spread_bps": 1.0,
            "order_flow_imbalance": 0.25,
            "microprice_edge_bps": 1.8,
            "depth_imbalance": 0.15,
            "funding_z": 0.3,
            "oi_shock_z": 0.2,
            "scheduled_event_risk": 0.1,
            "geopolitical_event_risk": 0.1,
            "event_confidence": 0.8,
        }
        snapshot = FeatureSnapshot(
            "BTC-USDT:perpetual",
            now,
            {
                name: FeatureValue(name, value, now, "runtime", ("bybit",), "v1", 93.0)
                for name, value in values.items()
            },
        )
        ctx = admission_context_from_feature_snapshot(snapshot)
        self.assertEqual(ctx.data_quality, "GOOD")
        self.assertEqual(ctx.data_quality_score, 93.0)
        self.assertEqual(ctx.venue_health_score, 90.0)
        self.assertEqual(ctx.forecast_edge_bps, 1.8)
        self.assertFalse(ctx.portfolio_observed)
        self.assertEqual(ctx.model_confidence, 0.0)


if __name__ == "__main__":
    unittest.main()
