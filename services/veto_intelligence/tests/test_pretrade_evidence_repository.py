from __future__ import annotations

import unittest

from veto_intelligence.admission import AdmissionContext
from veto_intelligence.pretrade_evidence_repository import _public_admission_payload


class PublicPretradeEvidenceBoundaryTests(unittest.TestCase):
    def test_private_portfolio_fields_are_removed_from_public_snapshot(self):
        ctx = AdmissionContext(
            data_quality="GOOD",
            data_quality_score=94.0,
            venue_health_score=91.0,
            time_integrity_score=96.0,
            spread_bps=1.2,
            expected_slippage_bps=0.7,
            venue_dislocation_bps=0.4,
            liquidity_vacuum_z=0.2,
            volatility_shock_z=0.1,
            order_flow_imbalance=0.3,
            microprice_edge_bps=2.1,
            depth_imbalance=0.25,
            liquidation_skew=0.05,
            funding_z=0.4,
            oi_shock_z=0.2,
            portfolio_observed=True,
            portfolio_risk_pct=9.5,
            portfolio_drawdown_pct=12.0,
            concentration_pct=67.0,
            correlated_exposure_pct=73.0,
            duplicate_exposure=True,
        )

        payload = _public_admission_payload(ctx)

        self.assertFalse(payload["portfolio_observed"])
        self.assertEqual(payload["portfolio_risk_pct"], 0.0)
        self.assertEqual(payload["portfolio_drawdown_pct"], 0.0)
        self.assertEqual(payload["concentration_pct"], 0.0)
        self.assertEqual(payload["correlated_exposure_pct"], 0.0)
        self.assertFalse(payload["duplicate_exposure"])
        self.assertEqual(payload["data_quality_score"], 94.0)
        self.assertEqual(payload["microprice_edge_bps"], 2.1)


if __name__ == "__main__":
    unittest.main()
