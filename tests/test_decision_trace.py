from services.veto_intelligence.veto_intelligence.decision_trace import compute_net_edge
from services.veto_intelligence.veto_intelligence.edge_attribution import attribute_edge


def test_pre_execution_expected_edge_uses_predicted_cost():
    net, stage = compute_net_edge(
        expected_edge_bps=30.0,
        predicted_execution_cost_bps=8.0,
        realized_execution_cost_bps=None,
        forward_return_bps=None,
    )
    assert net == 22.0
    assert stage == "POST_EXECUTION_EXPECTED"


def test_realized_net_edge_prefers_realized_cost():
    net, stage = compute_net_edge(
        expected_edge_bps=30.0,
        predicted_execution_cost_bps=8.0,
        realized_execution_cost_bps=12.0,
        forward_return_bps=40.0,
    )
    assert net == 28.0
    assert stage == "REALIZED_NET_EDGE"


def test_execution_can_be_dominant_edge_loss_stage():
    row = attribute_edge(
        expected_edge_bps=20.0,
        predicted_cost_bps=3.0,
        realized_cost_bps=15.0,
        forward_return_bps=18.0,
    )
    assert row.execution_surprise_bps == 12.0
    assert row.dominant_loss_stage == "EXECUTION"


def test_market_outcome_can_be_dominant_loss_stage():
    row = attribute_edge(
        expected_edge_bps=40.0,
        predicted_cost_bps=4.0,
        realized_cost_bps=5.0,
        forward_return_bps=-20.0,
    )
    assert row.forecast_error_bps == -60.0
    assert row.dominant_loss_stage == "MARKET_OUTCOME"
