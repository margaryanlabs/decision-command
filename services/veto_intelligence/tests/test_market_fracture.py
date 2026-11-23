from __future__ import annotations

from datetime import datetime, timedelta, timezone

import pytest

from veto_intelligence.market_fracture import (
    PRODUCTION_DECISION_AUTHORITY,
    RESEARCH_STATUS,
    FractureStatus,
    PressureChannel,
    estimate_market_fracture,
)
from veto_intelligence.market_state_snapshot import (
    HorizonState,
    create_shadow_snapshot,
    snapshot_payload,
)

NOW = datetime(2026, 10, 8, 12, 0, tzinfo=timezone.utc)


def channel(name: str, sensitivity: float = 0.01, cost: float = 1.0, cap: float = 100.0,
            available_at: datetime = NOW) -> PressureChannel:
    return PressureChannel(name, sensitivity, cost, cap, available_at)


def evaluate(channels: list[PressureChannel], **overrides: object):
    kwargs = {
        "current_regime_separation_margin": 1.0,
        "fracture_boundary_margin": 0.0,
        "channels": channels,
        "shock_side": "SELL",
        "state_available_at": NOW,
        "as_of": NOW,
        "max_age_seconds": 30.0,
        "horizon_seconds": 300,
        "sensitivity_model_version": "synthetic-local-v1",
    }
    kwargs.update(overrides)
    return estimate_market_fracture(**kwargs)


def test_fracture_keeps_production_boundary() -> None:
    assert RESEARCH_STATUS == "SHADOW"
    assert PRODUCTION_DECISION_AUTHORITY is False
    assert evaluate([channel("BTC")]).production_decision_authority is False


def test_single_channel_fracture_uses_one_hundred_usd_synthetic() -> None:
    value = evaluate([channel("BTC")])
    assert value.status is FractureStatus.ESTIMATED_LOCAL_SURROGATE
    assert value.estimated_pressure_usd == pytest.approx(100.0)
    assert value.quadratic_impact_cost_usd == pytest.approx(10_000.0)


def test_split_channels_minimize_quadratic_cost() -> None:
    value = evaluate([channel("BTC"), channel("SOL")])
    assert value.estimated_pressure_usd == pytest.approx(100.0)
    assert value.pressure_by_channel_usd["BTC"] == pytest.approx(50.0)
    assert value.pressure_by_channel_usd["SOL"] == pytest.approx(50.0)
    assert value.quadratic_impact_cost_usd == pytest.approx(5_000.0)


def test_capacity_cap_is_enforced_before_reallocation() -> None:
    value = evaluate([channel("BTC", cap=20), channel("SOL", cap=100)])
    assert value.pressure_by_channel_usd["BTC"] == pytest.approx(20.0)
    assert value.pressure_by_channel_usd["SOL"] == pytest.approx(80.0)


def test_unreachable_returns_no_fabricated_number() -> None:
    value = evaluate([channel("BTC", cap=50)])
    assert value.status is FractureStatus.UNREACHABLE_WITH_OBSERVED_CAPACITY
    assert value.estimated_pressure_usd is None
    assert value.quadratic_impact_cost_usd is None


def test_stale_evidence_fails_closed() -> None:
    stale = NOW - timedelta(minutes=2)
    value = evaluate([channel("BTC", available_at=stale)])
    assert value.status is FractureStatus.UNAVAILABLE_STALE_EVIDENCE
    assert value.estimated_pressure_usd is None


def test_future_evidence_is_rejected() -> None:
    with pytest.raises(ValueError, match="future-available"):
        evaluate([channel("BTC", available_at=NOW + timedelta(seconds=1))])


def test_already_at_boundary_requires_no_extra_pressure() -> None:
    value = evaluate([channel("BTC")], current_regime_separation_margin=-0.1)
    assert value.status is FractureStatus.ALREADY_AT_BOUNDARY
    assert value.estimated_pressure_usd == 0.0


def test_invalid_and_duplicate_channels_are_rejected() -> None:
    with pytest.raises(ValueError, match="unique"):
        evaluate([channel("BTC"), channel("BTC")])
    with pytest.raises(ValueError, match="positive"):
        evaluate([channel("BTC", cost=0)])


def state(horizon: str, available_at: datetime = NOW) -> HorizonState:
    return HorizonState(
        horizon=horizon,
        regime_label="FRAGILE_BULLISH",
        state_strength_index=0.7,
        evidence_coverage_index=0.8,
        uncertainty_label="HIGH",
        observed_at=available_at,
        available_at=available_at,
        feature_version="legacy-runtime-v80",
        missing_domains=("options",),
    )


def test_snapshot_is_versioned_horizon_sorted_and_stable() -> None:
    first = create_shadow_snapshot(decision_id="d-1", as_of=NOW, states=[state("4h"), state("5m")])
    second = create_shadow_snapshot(decision_id="d-1", as_of=NOW, states=[state("5m"), state("4h")])
    assert first.content_sha256 == second.content_sha256
    assert [s.horizon for s in first.states] == ["5m", "4h"]
    assert snapshot_payload(first)["production_decision_authority"] is False


def test_snapshot_rejects_future_information_and_duplicate_horizons() -> None:
    with pytest.raises(ValueError, match="future-available"):
        create_shadow_snapshot(decision_id="d-2", as_of=NOW, states=[state("1h", NOW + timedelta(seconds=1))])
    with pytest.raises(ValueError, match="unique"):
        create_shadow_snapshot(decision_id="d-2", as_of=NOW, states=[state("1h"), state("1h")])


def test_snapshot_does_not_invent_unobserved_strength() -> None:
    missing = HorizonState(
        horizon="1h", regime_label=None, state_strength_index=0.5,
        evidence_coverage_index=0.0, uncertainty_label="UNKNOWN",
        observed_at=NOW, available_at=NOW, feature_version="v1",
    )
    with pytest.raises(ValueError, match="unobserved"):
        create_shadow_snapshot(decision_id="d-3", as_of=NOW, states=[missing])

def test_volume_or_oi_proxy_capacity_is_rejected() -> None:
    proxy = PressureChannel(
        name="BTC", sensitivity_margin_per_usd=0.01,
        impact_cost_usd_per_usd_squared=1.0, max_observed_notional_usd=100,
        available_at=NOW, capacity_source="VOLUME_OI_PROXY",
    )
    with pytest.raises(ValueError, match="OBSERVED_L2"):
        evaluate([proxy])
