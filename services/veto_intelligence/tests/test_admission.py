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


def test_good_long_can_clear_admission_gate():
    result = evaluate_trade_admission(base_context(), "LONG")
    assert result.decision == "ENTER_LONG"
    assert result.confidence > 0.75
    assert result.evidence_coverage == 100.0
    assert result.net_edge_bps is not None and result.net_edge_bps > 0


def test_invalid_data_is_hard_veto_even_with_directional_edge():
    result = evaluate_trade_admission(
        base_context(data_quality="INVALID", data_quality_score=20.0, forecast_edge_bps=60.0),
        "LONG",
    )
    assert result.decision == "VETO"
    assert "DATA_QUALITY_OUTSIDE_BOUNDARY" in result.hard_vetoes


def test_major_event_window_is_hard_veto():
    result = evaluate_trade_admission(
        base_context(geopolitical_event_risk=0.95, event_confidence=0.95),
        "LONG",
    )
    assert result.decision == "VETO"
    assert "EVENT_RISK_WINDOW" in result.hard_vetoes


def test_cost_hurdle_prevents_false_entry():
    result = evaluate_trade_admission(
        base_context(spread_bps=7.0, expected_slippage_bps=8.0, forecast_edge_bps=9.0),
        "LONG",
    )
    assert result.decision == "WAIT"
    assert "EDGE_DOES_NOT_CLEAR_COST_AND_RISK_HURDLE" in result.review_reasons


def test_missing_macro_and_positioning_reduce_coverage_and_force_review():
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
    assert result.evidence_coverage < 80.0
    assert result.decision == "WAIT"
    assert "INCOMPLETE_INDEPENDENT_EVIDENCE" in result.review_reasons


def test_portfolio_governor_dominates_signal():
    policy = AdmissionPolicy(max_portfolio_risk_pct=2.0)
    result = evaluate_trade_admission(base_context(portfolio_risk_pct=3.2), "LONG", policy)
    assert result.decision == "VETO"
    assert "PORTFOLIO_RISK_LIMIT" in result.hard_vetoes
