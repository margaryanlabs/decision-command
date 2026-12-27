import unittest

from veto_intelligence.admission import AdmissionContext, AdmissionPolicy, evaluate_trade_admission


def base_context(**overrides):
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


class TradeAdmissionTests(unittest.TestCase):
    def test_good_long_can_clear_admission_gate(self):
        result = evaluate_trade_admission(base_context(), "LONG")
        self.assertEqual(result.decision, "ENTER_LONG")
        self.assertGreater(result.confidence, 0.75)
        self.assertEqual(result.evidence_coverage, 100.0)
        self.assertIsNotNone(result.net_edge_bps)
        self.assertGreater(result.net_edge_bps or 0.0, 0.0)

    def test_invalid_data_is_hard_veto_even_with_directional_edge(self):
        result = evaluate_trade_admission(
            base_context(data_quality="INVALID", data_quality_score=20.0, forecast_edge_bps=60.0),
            "LONG",
        )
        self.assertEqual(result.decision, "VETO")
        self.assertIn("DATA_QUALITY_OUTSIDE_BOUNDARY", result.hard_vetoes)

    def test_major_event_window_is_hard_veto(self):
        result = evaluate_trade_admission(
            base_context(geopolitical_event_risk=0.95, event_confidence=0.95),
            "LONG",
        )
        self.assertEqual(result.decision, "VETO")
        self.assertIn("EVENT_RISK_WINDOW", result.hard_vetoes)

    def test_score_blocker_is_explicit_and_does_not_clear_entry(self):
        # Sufficient empirical edge is NOT sufficient when the directional score is poor.
        ctx = base_context(
            order_flow_imbalance=-0.4,
            microprice_edge_bps=-3.0,
            depth_imbalance=-0.4,
            liquidation_skew=-0.4,
            macro_impulse_z=-0.6,
            flow_impulse_z=-0.5,
            forecast_edge_bps=20.0,
        )
        result = evaluate_trade_admission(ctx, "LONG")
        self.assertEqual(result.decision, "WAIT")
        self.assertIn("SCORE_BELOW_ADMISSION_THRESHOLD", result.review_reasons)
        self.assertEqual(result.hard_vetoes, [])

    def test_missing_forecast_blocks_even_when_default_coverage_passes(self):
        result = evaluate_trade_admission(base_context(forecast_edge_bps=None), "LONG")
        self.assertEqual(result.decision, "WAIT")
        self.assertEqual(result.evidence_coverage, 88.0)
        self.assertIn("FORECAST_EDGE_UNOBSERVED", result.review_reasons)
        self.assertNotIn("INCOMPLETE_INDEPENDENT_EVIDENCE", result.review_reasons)

    def test_missing_empirical_forecast_has_both_independent_blockers(self):
        result = evaluate_trade_admission(
            base_context(forecast_edge_bps=None), "LONG", AdmissionPolicy(min_evidence_coverage=90.0)
        )
        self.assertEqual(result.decision, "WAIT")
        self.assertIn("FORECAST_EDGE_UNOBSERVED", result.review_reasons)
        self.assertIn("INCOMPLETE_INDEPENDENT_EVIDENCE", result.review_reasons)
        # Coverage includes the economics family; this is not an arbitrary relaxation.
        self.assertLess(result.evidence_coverage, 100)

    def test_cost_hurdle_prevents_false_entry(self):
        result = evaluate_trade_admission(
            base_context(spread_bps=7.0, expected_slippage_bps=8.0, forecast_edge_bps=9.0),
            "LONG",
        )
        self.assertEqual(result.decision, "WAIT")
        self.assertIn("EDGE_DOES_NOT_CLEAR_COST_AND_RISK_HURDLE", result.review_reasons)

    def test_missing_macro_and_positioning_reduce_coverage_and_force_review(self):
        result = evaluate_trade_admission(
            base_context(
                macro_impulse_z=None,
                dollar_impulse_z=None,
                real_yield_impulse_z=None,
                financial_conditions_z=None,
                institutional_positioning_z=None,
                flow_impulse_z=None,
            ),
            "LONG",
        )
        self.assertLess(result.evidence_coverage, 80.0)
        self.assertEqual(result.decision, "WAIT")
        self.assertIn("INCOMPLETE_INDEPENDENT_EVIDENCE", result.review_reasons)

    def test_portfolio_governor_dominates_signal(self):
        policy = AdmissionPolicy(max_portfolio_risk_pct=2.0)
        result = evaluate_trade_admission(base_context(portfolio_risk_pct=3.2), "LONG", policy)
        self.assertEqual(result.decision, "VETO")
        self.assertIn("PORTFOLIO_RISK_LIMIT", result.hard_vetoes)

    def test_public_candidate_does_not_claim_portfolio_coverage(self):
        result = evaluate_trade_admission(base_context(portfolio_observed=False), "LONG")
        self.assertEqual(result.evidence_coverage, 84.0)
        self.assertEqual(result.decision, "WAIT")
        self.assertNotIn("INCOMPLETE_INDEPENDENT_EVIDENCE", result.review_reasons)

    def test_public_market_policy_renormalizes_coverage_without_private_portfolio(self):
        ctx = base_context(
            portfolio_observed=False,
            scheduled_event_risk=None,
            geopolitical_event_risk=None,
            event_confidence=None,
        )
        private_result = evaluate_trade_admission(ctx, "LONG")
        public_result = evaluate_trade_admission(
            ctx,
            "LONG",
            AdmissionPolicy(require_portfolio_context=False),
        )
        self.assertEqual(private_result.evidence_coverage, 72.0)
        self.assertEqual(public_result.evidence_coverage, 85.7)
        self.assertNotIn("INCOMPLETE_INDEPENDENT_EVIDENCE", public_result.review_reasons)

    def test_missing_private_portfolio_does_not_create_a_portfolio_block_reason(self):
        result = evaluate_trade_admission(
            base_context(
                portfolio_observed=False,
                order_flow_imbalance=1.5,
                microprice_edge_bps=8.0,
                depth_imbalance=1.2,
                liquidation_skew=1.0,
                macro_impulse_z=2.0,
                dollar_impulse_z=-1.5,
                real_yield_impulse_z=-1.2,
                financial_conditions_z=-1.0,
                institutional_positioning_z=1.5,
                flow_impulse_z=1.8,
                forecast_edge_bps=30.0,
                model_confidence=0.99,
                calibration_error=0.02,
            ),
            "LONG",
        )
        self.assertNotIn("PRIVATE_PORTFOLIO_CONTEXT_REQUIRED", result.review_reasons)
        self.assertNotIn("PORTFOLIO_RISK_LIMIT", result.hard_vetoes)
        self.assertEqual(result.evidence_coverage, 84.0)


if __name__ == "__main__":
    unittest.main()
