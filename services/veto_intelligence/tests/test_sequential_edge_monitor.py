from decimal import Decimal

from veto_intelligence.sequential_edge_monitor import update_edge_posterior


def test_positive_stream_keeps_edge_healthy():
    state = update_edge_posterior(Decimal("0.8"), [Decimal("3"), Decimal("4"), Decimal("2")])
    assert state.state == "HEALTHY"
    assert state.posterior_alive > Decimal("0.5")


def test_persistent_losses_quarantine_edge():
    state = update_edge_posterior(
        Decimal("0.8"),
        [Decimal("-15")] * 30,
        expected_edge_bps=Decimal("3"),
        noise_scale_bps=Decimal("10"),
    )
    assert state.state == "QUARANTINE"
    assert state.posterior_alive <= Decimal("0.15")


def test_moderate_deterioration_can_enter_watch():
    state = update_edge_posterior(
        Decimal("0.55"),
        [Decimal("-3")] * 10,
        expected_edge_bps=Decimal("2"),
        noise_scale_bps=Decimal("12"),
    )
    assert state.state in {"WATCH", "QUARANTINE"}
