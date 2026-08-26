from veto_intelligence.admission import AdmissionContext
from veto_intelligence.chatgpt_scenario import simulate_admission_scenario


def _ctx() -> AdmissionContext:
    return AdmissionContext(
        data_quality="GOOD",
        data_quality_score=95.0,
        venue_health_score=94.0,
        time_integrity_score=96.0,
        spread_bps=2.0,
        expected_slippage_bps=1.0,
        venue_dislocation_bps=1.0,
        liquidity_vacuum_z=0.0,
        volatility_shock_z=0.0,
        order_flow_imbalance=0.35,
        microprice_edge_bps=2.5,
        depth_imbalance=0.30,
        liquidation_skew=0.15,
        funding_z=0.2,
        oi_shock_z=0.4,
        macro_impulse_z=0.4,
        dollar_impulse_z=-0.2,
        real_yield_impulse_z=-0.1,
        institutional_positioning_z=0.3,
        flow_impulse_z=0.4,
        scheduled_event_risk=0.1,
        geopolitical_event_risk=0.1,
        event_confidence=0.9,
        portfolio_observed=False,
        forecast_edge_bps=20.0,
        model_confidence=0.85,
        calibration_error=0.05,
        evidence_age_seconds=5.0,
    )


def test_scenario_can_degrade_an_admissible_setup():
    result = simulate_admission_scenario(
        admission=_ctx(),
        direction="LONG",
        shocks=[
            {"metric": "geopolitical_event_risk", "mode": "set", "value": 1.0},
            {"metric": "volatility_shock_z", "mode": "set", "value": 4.0},
        ],
    )
    assert result["scenario"]["decision"] == "VETO"
    assert "EVENT_RISK_WINDOW" in result["scenario"]["hard_vetoes"]
    assert result["delta"]["score"] <= 0


def test_scenario_rejects_private_portfolio_metrics():
    try:
        simulate_admission_scenario(
            admission=_ctx(),
            direction="LONG",
            shocks=[{"metric": "portfolio_risk_pct", "mode": "set", "value": 9.0}],
        )
    except ValueError as exc:
        assert "private" in str(exc)
    else:
        raise AssertionError("private portfolio shock should be rejected")
