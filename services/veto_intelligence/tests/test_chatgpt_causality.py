from veto_intelligence.admission import AdmissionContext
from veto_intelligence.chatgpt_causality import build_causality_graph


def _ctx() -> AdmissionContext:
    return AdmissionContext(
        data_quality="GOOD",
        data_quality_score=95.0,
        venue_health_score=94.0,
        time_integrity_score=98.0,
        spread_bps=1.0,
        expected_slippage_bps=1.0,
        venue_dislocation_bps=0.5,
        liquidity_vacuum_z=1.7,
        volatility_shock_z=2.1,
        order_flow_imbalance=-0.42,
        microprice_edge_bps=-1.2,
        depth_imbalance=-0.25,
        liquidation_skew=-0.4,
        funding_z=2.6,
        oi_shock_z=1.3,
        basis_z=1.1,
        macro_impulse_z=-1.5,
        dollar_impulse_z=2.0,
        real_yield_impulse_z=1.6,
        financial_conditions_z=1.2,
        institutional_positioning_z=-0.8,
        flow_impulse_z=-1.0,
        scheduled_event_risk=0.2,
        geopolitical_event_risk=0.1,
        event_confidence=0.9,
        portfolio_observed=False,
        forecast_edge_bps=None,
        model_confidence=0.8,
        calibration_error=0.1,
        evidence_age_seconds=2.0,
    )


def test_causality_graph_uses_only_observed_metrics_and_association_label() -> None:
    edges = build_causality_graph(_ctx())
    assert edges
    assert all(edge["relationship"] == "OBSERVED_ASSOCIATION" for edge in edges)
    by_metric = {edge["metric"]: edge for edge in edges}
    assert by_metric["dollar_impulse_z"]["observed_value"] == 2.0
    assert by_metric["dollar_impulse_z"]["strength"] == "STRONG"
    assert by_metric["funding_z"]["strength"] == "EXTREME"


def test_causality_graph_does_not_create_missing_macro_edges() -> None:
    ctx = _ctx()
    ctx.macro_impulse_z = None
    ctx.real_yield_impulse_z = None
    metrics = {edge["metric"] for edge in build_causality_graph(ctx)}
    assert "macro_impulse_z" not in metrics
    assert "real_yield_impulse_z" not in metrics
