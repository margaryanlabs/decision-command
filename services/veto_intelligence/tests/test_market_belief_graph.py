from __future__ import annotations

from dataclasses import replace
from datetime import datetime, timedelta, timezone

import pytest

from veto_intelligence.market_belief import BeliefStatus, RegimeBelief
from veto_intelligence.market_belief_graph import (
    PRODUCTION_DECISION_AUTHORITY,
    CrossHorizonStatus,
    belief_to_horizon_state,
    compare_shadow_horizon_beliefs,
)

NOW = datetime(2026, 10, 8, 12, tzinfo=timezone.utc)


def belief(horizon, bullish):
    return RegimeBelief(
        status=BeliefStatus.MODEL_IMPLIED_SHADOW,
        horizon=horizon, as_of=NOW, model_version="fit-shadow-v1",
        regime_weights=(("BULL", bullish), ("BEAR", 1 - bullish)),
        leading_regime="BULL" if bullish >= 0.5 else "BEAR",
        strength_index=max(bullish, 1 - bullish),
        model_entropy_index=0.4,
        evidence_coverage_index=1.0, used_features=("spot",),
        missing_domains=("onchain",),
        latest_observed_at=NOW - timedelta(seconds=2),
        latest_available_at=NOW - timedelta(seconds=1),
    )


def test_agreeing_horizons_have_zero_divergence():
    result = compare_shadow_horizon_beliefs([belief("5m", 0.85), belief("1h", 0.85)])
    assert result.status is CrossHorizonStatus.OBSERVED_DIVERGENCE_INDEX
    assert result.normalized_js_divergence_index == pytest.approx(0.0, abs=1e-12)
    assert result.production_decision_authority is False


def test_strong_opposite_relative_beliefs_expose_horizon_divergence():
    result = compare_shadow_horizon_beliefs([belief("1h", 0.01), belief("5m", 0.99)])
    assert result.normalized_js_divergence_index > 0.8
    assert result.largest_disagreement_pair == ("5m", "1h")
    assert result.largest_pairwise_js_index > 0.8


def test_missing_one_horizon_does_not_fabricate_fracture_index():
    missing = replace(
        belief("1h", 0.5),
        status=BeliefStatus.UNAVAILABLE_NO_FRESH_EVIDENCE,
        regime_weights=(), leading_regime=None, strength_index=None,
        model_entropy_index=None, latest_observed_at=None, latest_available_at=None,
    )
    result = compare_shadow_horizon_beliefs([belief("5m", 0.9), missing])
    assert result.status is CrossHorizonStatus.UNAVAILABLE_EVIDENCE
    assert result.normalized_js_divergence_index is None


def test_different_label_taxonomy_is_not_implicitly_mapped():
    opposite = replace(belief("1h", 0.9), regime_weights=(("TREND", 0.9), ("RANGE", 0.1)))
    result = compare_shadow_horizon_beliefs([belief("5m", 0.9), opposite])
    assert result.status is CrossHorizonStatus.INCOMPATIBLE_REGIME_LABELS
    assert result.normalized_js_divergence_index is None


def test_misaligned_decision_timestamps_fail_closed():
    later = replace(belief("1h", 0.6), as_of=NOW + timedelta(seconds=1))
    with pytest.raises(ValueError, match="aligned"):
        compare_shadow_horizon_beliefs([belief("5m", 0.6), later])


def test_snapshot_bridge_retains_real_source_time_and_uncalibrated_label():
    result = belief_to_horizon_state(belief("5m", 0.9))
    assert result.horizon == "5m"
    assert result.regime_label == "BULL"
    assert result.state_strength_index == pytest.approx(0.9)
    assert result.uncertainty_label.startswith("UNVALIDATED_")
    assert result.missing_domains == ("onchain",)
    assert result.available_at == NOW - timedelta(seconds=1)


def test_snapshot_bridge_refuses_absent_or_live_authorized_beliefs():
    missing = replace(belief("5m", 0.9), status=BeliefStatus.UNAVAILABLE_NO_FRESH_EVIDENCE)
    with pytest.raises(ValueError, match="unavailable"):
        belief_to_horizon_state(missing)
    authorized = replace(belief("5m", 0.9), production_decision_authority=True)
    with pytest.raises(ValueError, match="authority"):
        belief_to_horizon_state(authorized)


def test_only_research_authority_for_cross_horizon_fracture():
    assert PRODUCTION_DECISION_AUTHORITY is False
