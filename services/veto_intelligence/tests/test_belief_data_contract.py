from __future__ import annotations

from dataclasses import replace
from datetime import datetime, timedelta, timezone

import pytest

from veto_intelligence.belief_data_contract import (
    PRODUCTION_DECISION_AUTHORITY,
    RESEARCH_STATUS,
    ResearchFeatureVintage,
    ResearchRegimeVintage,
    assemble_asof_training_dataset,
)
from veto_intelligence.market_belief import FeatureAxis

NOW = datetime(2026, 10, 8, 12, tzinfo=timezone.utc)
SEEN = NOW - timedelta(minutes=10)
AXES = (FeatureAxis("funding", "derivatives"), FeatureAxis("flow", "flow"))


def feature(name="funding", *, observed=SEEN-timedelta(seconds=5),
            available=SEEN-timedelta(seconds=2), value=1.0, quality=0.90,
            lineage=None, domain=None, episode="ep-1"):
    return ResearchFeatureVintage(
        instrument_id="BTCUSDT", horizon="5m", episode_id=episode,
        name=name, domain=domain or ("derivatives" if name == "funding" else "flow"),
        value=value, observed_at=observed, available_at=available,
        lineage_reference=lineage or f"raw:{name}:{observed.isoformat()}",
        calculation_version="source-v1", quality_index=quality,
    )


def regime(*, observed=SEEN, available=SEEN+timedelta(seconds=1),
           model_version="regime-prob-v1", episode="ep-1"):
    return ResearchRegimeVintage(
        instrument_id="BTCUSDT", horizon="5m", episode_id=episode,
        primary_regime="TREND", observed_at=observed, available_at=available,
        model_version=model_version,
        feature_snapshot_reference=f"BTCUSDT:{observed.isoformat()}",
    )


def assemble(features, regimes=None):
    return assemble_asof_training_dataset(
        instrument_id="BTCUSDT", horizon="5m", training_cutoff=NOW,
        axes=AXES, features=features, regimes=regimes if regimes is not None else [regime()],
        label_model_version="regime-prob-v1",
        maximum_feature_age_seconds=60, minimum_feature_quality=0.70,
    )


def test_verified_vintages_assemble_without_fake_defaults():
    data = assemble([feature("funding"), feature("flow")])
    assert data.readiness.status == "PIT_EVIDENCE_PRESENT_UNVALIDATED_LABELS"
    assert data.readiness.coverage_index == 1.0
    assert data.rows[0].features == {"funding": 1.0, "flow": 1.0}
    assert data.rows[0].feature_available_at["funding"] < SEEN
    assert data.rows[0].feature_observed_at["funding"] == SEEN - timedelta(seconds=5)
    assert data.rows[0].feature_lineage["flow"].startswith("raw:")
    assert data.rows[0].episode_id == "BTCUSDT:ep-1"
    assert data.production_decision_authority is False


def test_unpublished_vintage_is_not_used_as_historical_feature():
    future_available = SEEN + timedelta(seconds=3)
    data = assemble([feature(available=future_available), feature("flow")])
    assert data.rows[0].features["funding"] is None
    assert data.readiness.future_available_feature_values == 1
    assert data.readiness.coverage_index == 0.5


def test_post_observation_vintage_cannot_look_back_into_training_state():
    data = assemble([feature(observed=SEEN + timedelta(seconds=1),
                             available=SEEN + timedelta(seconds=2))])
    assert data.readiness.missing_feature_values == 2
    assert data.readiness.observed_feature_values == 0


def test_stale_feature_is_explicitly_suppressed():
    data = assemble([feature(observed=SEEN - timedelta(minutes=3),
                             available=SEEN - timedelta(minutes=2))])
    assert data.readiness.stale_feature_values == 1
    assert data.readiness.observed_feature_values == 0


def test_low_quality_is_not_reported_as_independent_evidence():
    data = assemble([feature(quality=0.25), feature("flow")])
    assert data.rows[0].features["funding"] is None
    assert data.readiness.quality_suppressed_feature_values == 1


def test_unavailable_label_at_training_cutoff_is_excluded():
    data = assemble([feature("funding")], [
        regime(available=NOW + timedelta(seconds=1))
    ])
    assert data.readiness.eligible_labels == 0
    assert data.readiness.status == "NO_POINT_IN_TIME_LABELS"
    assert data.rows == ()


def test_domain_inconsistency_is_rejected():
    with pytest.raises(ValueError, match="domain attribution"):
        assemble([feature(domain="options")])


def test_missing_lineage_rejected_instead_of_guessed():
    with pytest.raises(ValueError, match="lineage"):
        assemble([replace(feature(), lineage_reference="")])


def test_regime_version_drift_requires_new_dataset():
    with pytest.raises(ValueError, match="version drift"):
        assemble([feature()], [regime(model_version="new-v2")])


def test_duplicate_provenance_is_rejected():
    f = feature()
    with pytest.raises(ValueError, match="duplicate feature"):
        assemble([f, f])


def test_valid_revision_selects_version_published_before_event():
    f1 = feature(value=1.0, available=SEEN - timedelta(seconds=4), lineage="raw:old")
    f2 = feature(value=2.0, available=SEEN - timedelta(seconds=1), lineage="raw:new")
    f3 = feature(value=1000.0, available=SEEN + timedelta(seconds=1), lineage="raw:revision-future")
    result = assemble([f1, f2, f3])
    assert result.rows[0].features["funding"] == 2.0
    assert result.rows[0].feature_lineage["funding"] == "raw:new"


def test_independent_instruments_are_never_mixed():
    eth = replace(feature("funding"), instrument_id="ETHUSDT")
    result = assemble([eth])
    assert result.rows[0].features["funding"] is None


def test_feature_episode_cannot_be_bridged():
    data = assemble([feature("funding", episode="ep-another")])
    assert data.rows[0].features["funding"] is None


def test_research_contract_has_no_production_authority():
    assert RESEARCH_STATUS == "SHADOW"
    assert PRODUCTION_DECISION_AUTHORITY is False


def test_low_quality_new_revision_does_not_resurrect_old_valid_value():
    previous = feature(value=1.0, available=SEEN-timedelta(seconds=4), lineage="old-good")
    revision = feature(value=99.0, quality=0.10, available=SEEN-timedelta(seconds=1), lineage="new-bad")
    result = assemble([previous, revision])
    assert result.rows[0].features["funding"] is None
    assert result.readiness.quality_suppressed_feature_values == 1


def test_explicit_latest_null_revision_withdraws_prior_feature():
    previous = feature(value=1.0, available=SEEN-timedelta(seconds=4), lineage="old")
    withdrawn = feature(value=None, available=SEEN-timedelta(seconds=1), lineage="withdrawn")
    result = assemble([previous, withdrawn])
    assert result.rows[0].features["funding"] is None


def test_same_time_conflicting_lineage_does_not_choose_arbitrarily():
    first = feature(value=1.0, lineage="native-feed-a")
    contradictory = feature(value=2.0, lineage="native-feed-b")
    with pytest.raises(ValueError, match="ambiguous same-time feature revision"):
        assemble([first, contradictory])
