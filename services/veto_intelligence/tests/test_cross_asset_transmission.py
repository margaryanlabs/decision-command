from decimal import Decimal

from veto_intelligence.cross_asset_propagation import CrossAssetEdge
from veto_intelligence.cross_asset_transmission import (
    TransmissionSample,
    assess_transmission_window,
    fit_transmission_profile,
)


def edge():
    return CrossAssetEdge(
        "DXY",
        "BTC",
        2,
        Decimal("0.80"),
        Decimal("0.10"),
        Decimal("0.50"),
        Decimal("0.85"),
    )


def samples(n=20):
    return tuple(
        TransmissionSample(Decimal("10"), Decimal("5") + Decimal(i % 3) / Decimal("10"), 2 + (i % 2))
        for i in range(n)
    )


def test_fit_profile_recovers_positive_beta_and_lag():
    p = fit_transmission_profile(edge(), samples())
    assert p.sample_size == 20
    assert p.expected_beta > Decimal("0.45")
    assert Decimal("2") <= p.expected_lag_steps <= Decimal("3")
    assert p.confidence >= Decimal("0.55")


def test_early_window_is_reduced_not_allowed_full_size():
    p = fit_transmission_profile(edge(), samples())
    a = assess_transmission_window(
        p,
        source_impulse_bps=Decimal("20"),
        realized_target_bps=Decimal("1"),
        elapsed_steps=Decimal("0"),
    )
    assert a.state == "EARLY"
    assert a.size_multiplier == Decimal("0.25")


def test_in_window_allows_only_remaining_unpriced_fraction():
    p = fit_transmission_profile(edge(), samples())
    a = assess_transmission_window(
        p,
        source_impulse_bps=Decimal("20"),
        realized_target_bps=Decimal("4"),
        elapsed_steps=Decimal("2.5"),
    )
    assert a.state == "IN_WINDOW"
    assert Decimal("0") < a.size_multiplier < Decimal("1")


def test_already_priced_move_blocks_chasing():
    p = fit_transmission_profile(edge(), samples())
    a = assess_transmission_window(
        p,
        source_impulse_bps=Decimal("20"),
        realized_target_bps=Decimal("11"),
        elapsed_steps=Decimal("2"),
    )
    assert a.state == "ALREADY_PRICED"
    assert a.size_multiplier == Decimal("0")


def test_late_window_blocks_after_expected_lag_expires():
    p = fit_transmission_profile(edge(), samples())
    a = assess_transmission_window(
        p,
        source_impulse_bps=Decimal("20"),
        realized_target_bps=Decimal("2"),
        elapsed_steps=Decimal("8"),
    )
    assert a.state == "LATE"
    assert a.size_multiplier == Decimal("0")


def test_wrong_direction_invalidates_propagation():
    p = fit_transmission_profile(edge(), samples())
    a = assess_transmission_window(
        p,
        source_impulse_bps=Decimal("20"),
        realized_target_bps=Decimal("-2"),
        elapsed_steps=Decimal("2"),
    )
    assert a.state == "LATE"
    assert a.size_multiplier == Decimal("0")


def test_small_sample_is_insufficient():
    p = fit_transmission_profile(edge(), samples(3))
    a = assess_transmission_window(
        p,
        source_impulse_bps=Decimal("20"),
        realized_target_bps=Decimal("1"),
        elapsed_steps=Decimal("2"),
    )
    assert a.state == "INSUFFICIENT"
    assert a.size_multiplier == Decimal("0")
