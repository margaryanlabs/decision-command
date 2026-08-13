from veto_intelligence.admission import AdmissionContext, AdmissionResult
from veto_intelligence.admission_replay import build_admission_snapshot, classify_regime, to_replay_observation


def _ctx(**overrides):
    base = dict(
        data_quality="GOOD", data_quality_score=90, venue_health_score=90, time_integrity_score=95,
        spread_bps=2, expected_slippage_bps=1, venue_dislocation_bps=0.5, liquidity_vacuum_z=0.2,
        volatility_shock_z=0.1, order_flow_imbalance=0.8, microprice_edge_bps=2.4,
        depth_imbalance=0.6, liquidation_skew=0.3, funding_z=0.1, oi_shock_z=0.4,
    )
    base.update(overrides)
    return AdmissionContext(**base)


def test_classifies_event_before_other_regimes():
    ctx = _ctx(volatility_shock_z=2.0, scheduled_event_risk=0.8)
    assert classify_regime(ctx) == "EVENT"


def test_builds_cost_adjusted_replay_observation():
    ctx = _ctx()
    result = AdmissionResult(
        decision="ENTER_LONG", direction="LONG", score=78.0, confidence=0.72,
        net_edge_bps=9.0, required_edge_bps=7.0, evidence_coverage=92.0,
    )
    snap = build_admission_snapshot(
        symbol="BTCUSDT", event_ts="2026-08-13T12:00:00Z", model_version="admission-v1",
        ctx=ctx, result=result, forward_return_bps=15.0,
    )
    obs = to_replay_observation(snap)
    assert snap.regime == "TREND"
    assert snap.estimated_cost_bps == 2.0
    assert obs.directional_return_bps == 13.0
