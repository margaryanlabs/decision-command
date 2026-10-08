from __future__ import annotations

from dataclasses import replace
from datetime import datetime, timedelta, timezone

import pytest

from veto_intelligence.market_belief import (
    CALIBRATION_STATUS,
    PRODUCTION_DECISION_AUTHORITY,
    RESEARCH_STATUS,
    BeliefStatus,
    FeatureAxis,
    LabelledState,
    ObservedFeature,
    filter_shadow_belief,
    fit_shadow_regime_model,
    project_shadow_regime_survival,
)

NOW = datetime(2026, 10, 8, 12, tzinfo=timezone.utc)
CUTOFF = NOW - timedelta(days=1)
TRAIN_START = CUTOFF - timedelta(hours=15)


def labelled_history(axes=("oi_z", "flow_z"), *, corrupt_cutoff=False):
    rows = []
    for episode in range(3):
        start = TRAIN_START + timedelta(hours=episode * 5)
        for i in range(40):
            label = "BULL" if (i // 8) % 2 == 0 else "BEAR"
            direction = 1.0 if label == "BULL" else -1.0
            at = start + timedelta(minutes=i * 5)
            perturbation = 0.06 * ((i * 7 + episode) % 9 - 4)
            features = {name: direction + perturbation for name in axes}
            rows.append(
                LabelledState(
                    episode_id=f"episode-{episode}",
                    regime=label, horizon="5m", observed_at=at,
                    available_at=at + timedelta(seconds=2),
                    features=features,
                    feature_available_at={name: at - timedelta(seconds=1) for name in axes},
                    feature_observed_at={name: at - timedelta(seconds=2) for name in axes},
                    feature_lineage={name: f"canonical:{name}:{episode}:{i}" for name in axes},
                )
            )
    if corrupt_cutoff:
        rows[-1] = replace(rows[-1], available_at=CUTOFF + timedelta(minutes=1))
    return rows


def fitted(axes=None):
    if axes is None:
        axes = [FeatureAxis("oi_z", "derivatives"), FeatureAxis("flow_z", "flow")]
    return fit_shadow_regime_model(
        labelled_history(tuple(axis.name for axis in axes)),
        horizon="5m", step_seconds=300, axes=axes, regimes=["BULL", "BEAR"],
        trained_until=CUTOFF, model_version="test-shadow-hmm-v1",
    )


def live(name, value, *, age=0, availability=None, quality=1.0):
    stamp = NOW - timedelta(seconds=age)
    return ObservedFeature(
        name=name, value=value, observed_at=stamp,
        available_at=availability or stamp,
        lineage_reference=f"canonical:{name}", quality_index=quality,
    )


def filtered(model=None, observations=None, **kwargs):
    model = model or fitted()
    observations = observations if observations is not None else [live("oi_z", 1.3), live("flow_z", 1.2)]
    return filter_shadow_belief(
        model, observations, as_of=NOW, max_age_seconds=30,
        **kwargs,
    )


def test_fitted_model_has_empirical_nonuniform_markov_transition_rows():
    model = fitted()
    assert model.sample_counts == (72, 48)
    assert all(n >= 2 for n in model.transition_counts)
    assert all(sum(row) == pytest.approx(1.0) for row in model.transition_weights)
    assert model.transition_weights[0][0] > model.transition_weights[0][1]
    assert model.production_decision_authority is False


def test_positive_observation_prefers_bullish_relative_model_weight():
    state = filtered()
    weights = dict(state.regime_weights)
    assert state.status is BeliefStatus.MODEL_IMPLIED_SHADOW
    assert weights["BULL"] > weights["BEAR"]
    assert sum(weights.values()) == pytest.approx(1.0)
    assert state.leading_regime == "BULL"
    assert 0 <= state.model_entropy_index <= 1
    assert state.evidence_coverage_index == 1.0
    assert state.calibration_status == CALIBRATION_STATUS
    assert state.production_decision_authority is False


def test_opposite_evidence_prefers_bearish_model_weight():
    state = filtered(observations=[live("oi_z", -1.3), live("flow_z", -1.2)])
    assert state.leading_regime == "BEAR"


def test_missing_and_stale_domains_are_explicit_without_invented_weights():
    value = filtered(observations=[live("oi_z", 1.0, age=180), live("flow_z", 1.0, age=180)])
    assert value.status is BeliefStatus.UNAVAILABLE_NO_FRESH_EVIDENCE
    assert value.regime_weights == ()
    assert value.leading_regime is None
    assert value.strength_index is None
    assert value.evidence_coverage_index == 0
    assert value.missing_domains == ("derivatives", "flow")


def test_future_published_data_cannot_be_used_at_decision_time():
    future = NOW + timedelta(minutes=1)
    value = filtered(observations=[
        live("oi_z", 4.0, availability=future),
        live("flow_z", 1.0),
    ])
    assert value.evidence_coverage_index == 0.5
    assert value.used_features == ("flow_z",)
    assert value.missing_domains == ("derivatives",)


def test_unobserved_domain_cannot_receive_default_coverage():
    value = filtered(observations=[live("oi_z", 1.0)])
    assert value.evidence_coverage_index == pytest.approx(0.5)
    assert value.missing_domains == ("flow",)


def test_same_domain_redundant_feature_does_not_double_log_likelihood():
    axes = [FeatureAxis("oi_z", "derivatives"), FeatureAxis("oi_clone", "derivatives")]
    model = fitted(axes)
    single = filtered(model, [live("oi_z", 1.1)])
    doubled = filtered(model, [live("oi_z", 1.1), live("oi_clone", 1.1)])
    assert dict(single.regime_weights) == pytest.approx(dict(doubled.regime_weights))
    assert single.evidence_coverage_index == doubled.evidence_coverage_index == 1.0


def test_training_cutoff_enforced_even_when_observation_is_historical():
    axes = [FeatureAxis("oi_z", "derivatives")]
    with pytest.raises(ValueError, match="not available"):
        fit_shadow_regime_model(
            labelled_history(("oi_z",), corrupt_cutoff=True),
            horizon="5m", step_seconds=300, axes=axes, regimes=["BULL", "BEAR"],
            trained_until=CUTOFF, model_version="v1",
        )


def test_no_temporal_overlap_with_training_window():
    model = fitted()
    with pytest.raises(ValueError, match="strictly after training"):
        filter_shadow_belief(
            model, [live("oi_z", 1.0)], as_of=CUTOFF, max_age_seconds=60
        )


def test_gap_bridging_is_not_counted_as_one_transition():
    # Deliberate 30-minute gap between two otherwise 5-minute observations:
    # the fitter must not count it as a direct 5-minute regime transition.
    rows = labelled_history()
    changed = []
    for row in rows:
        if row.episode_id == "episode-1" and row.observed_at.minute == 0:
            row = replace(row, observed_at=row.observed_at + timedelta(minutes=2),
                          available_at=row.available_at + timedelta(minutes=2))
        changed.append(row)
    model = fit_shadow_regime_model(
        changed, horizon="5m", step_seconds=300,
        axes=[FeatureAxis("oi_z", "derivatives"), FeatureAxis("flow_z", "flow")],
        regimes=["BULL", "BEAR"], trained_until=CUTOFF,
        model_version="test-gap-v1",
    )
    assert sum(model.transition_counts) < 3 * 39


def test_stepwise_first_exit_weights_are_normalized():
    model = fitted()
    belief = filtered(model=model)
    forecast = project_shadow_regime_survival(model, belief, steps=5)
    destinations = dict(forecast.first_exit_destination_weights)
    assert 0 <= forecast.survival_model_weight <= 1
    assert sum(destinations.values()) + forecast.survival_model_weight == pytest.approx(1.0)
    assert forecast.calibration_status == CALIBRATION_STATUS
    assert forecast.production_decision_authority is False


def test_first_exit_differs_from_terminal_regime_probability_due_to_returns():
    model = fitted()
    belief = filtered(model=model)
    projected = project_shadow_regime_survival(model, belief, steps=2)
    start = dict(belief.regime_weights)
    exact_no_exit = sum(
        start[regime] * model.transition_weights[i][i] ** 2
        for i, regime in enumerate(model.regimes)
    )
    assert projected.survival_model_weight == pytest.approx(exact_no_exit)


def test_no_survival_number_if_evidence_is_unavailable():
    model = fitted()
    missing = filtered(model, [])
    forecast = project_shadow_regime_survival(model, missing, steps=2)
    assert forecast.status is BeliefStatus.UNAVAILABLE_NO_FRESH_EVIDENCE
    assert forecast.survival_model_weight is None


def test_previous_belief_requires_same_model_and_positive_time_order():
    model = fitted()
    belief = filtered(model)
    with pytest.raises(ValueError, match="forward"):
        filtered(model, [live("oi_z", 1.0)], previous=belief)


def test_research_belief_does_not_authorize_execution():
    assert RESEARCH_STATUS == "SHADOW"
    assert PRODUCTION_DECISION_AUTHORITY is False


def test_future_availability_of_training_feature_is_not_fitted():
    rows = labelled_history()
    first = rows[0]
    rows[0] = replace(
        first,
        feature_available_at={
            **first.feature_available_at,
            "oi_z": first.observed_at + timedelta(seconds=1),
        },
    )
    with pytest.raises(ValueError, match="observation/publication ordering"):
        fit_shadow_regime_model(
            rows, horizon="5m", step_seconds=300,
            axes=[FeatureAxis("oi_z", "derivatives"), FeatureAxis("flow_z", "flow")],
            regimes=["BULL", "BEAR"], trained_until=CUTOFF,
            model_version="v-feature-leak-test",
        )


def test_training_feature_without_lineage_fails_closed():
    rows = labelled_history()
    rows[0] = replace(rows[0], feature_lineage={"flow_z": "canonical:flow"})
    with pytest.raises(ValueError, match="source lineage"):
        fit_shadow_regime_model(
            rows, horizon="5m", step_seconds=300,
            axes=[FeatureAxis("oi_z", "derivatives"), FeatureAxis("flow_z", "flow")],
            regimes=["BULL", "BEAR"], trained_until=CUTOFF,
            model_version="v-unobserved-lineage",
        )


def test_previous_belief_transition_steps_must_match_event_time_gap():
    model = fitted()
    state = filtered(model)
    earlier = replace(
        state, as_of=NOW - timedelta(minutes=15),
        latest_observed_at=NOW - timedelta(minutes=15, seconds=2),
        latest_available_at=NOW - timedelta(minutes=15, seconds=1),
    )
    with pytest.raises(ValueError, match="elapsed_steps"):
        filtered(model, [live("oi_z", 1.0)], previous=earlier, elapsed_steps=1)
    updated = filtered(model, [live("oi_z", 1.0)], previous=earlier, elapsed_steps=3)
    assert updated.status is BeliefStatus.MODEL_IMPLIED_SHADOW


def test_old_observed_feature_cannot_be_revived_by_recent_publication():
    model = fitted()
    late_publication = ObservedFeature(
        name="oi_z", value=1.0,
        observed_at=NOW - timedelta(minutes=20),
        available_at=NOW - timedelta(seconds=1),
        lineage_reference="canonical:late-release",
        quality_index=1.0,
    )
    result = filtered(model, [late_publication])
    assert result.status is BeliefStatus.UNAVAILABLE_NO_FRESH_EVIDENCE
    assert result.evidence_coverage_index == 0.0


def test_previously_cached_belief_with_future_evidence_is_rejected():
    model = fitted()
    current = filtered(model)
    bad_prior = replace(
        current, as_of=NOW - timedelta(minutes=5),
        latest_available_at=NOW - timedelta(seconds=1),
    )
    with pytest.raises(ValueError, match="post-cutoff evidence"):
        filtered(model, [live("oi_z", 1.0)], previous=bad_prior)


def test_previously_cached_belief_invalid_model_weights_are_rejected():
    model = fitted()
    current = filtered(model)
    prior = replace(
        current, as_of=NOW - timedelta(minutes=5),
        latest_observed_at=NOW - timedelta(minutes=5, seconds=2),
        latest_available_at=NOW - timedelta(minutes=5, seconds=1),
        regime_weights=(("BULL", 0.9), ("BEAR", 0.9)),
    )
    with pytest.raises(ValueError, match="invalid model weights"):
        filtered(model, [live("oi_z", 1.0)], previous=prior)


def test_original_feature_observation_time_is_not_guessed_from_label_time():
    rows = labelled_history()
    rows[0] = replace(rows[0], feature_observed_at={})
    with pytest.raises(ValueError, match="original feature observed_at"):
        fit_shadow_regime_model(
            rows, horizon="5m", step_seconds=300,
            axes=[FeatureAxis("oi_z", "derivatives"), FeatureAxis("flow_z", "flow")],
            regimes=["BULL", "BEAR"], trained_until=CUTOFF,
            model_version="v-replay-event-lineage",
        )


def test_training_feature_cannot_be_published_before_it_exists():
    rows = labelled_history()
    first = rows[0]
    rows[0] = replace(first, feature_observed_at={
        **first.feature_observed_at,
        "oi_z": first.feature_available_at["oi_z"] + timedelta(seconds=1),
    })
    with pytest.raises(ValueError, match="observation/publication ordering"):
        fit_shadow_regime_model(
            rows, horizon="5m", step_seconds=300,
            axes=[FeatureAxis("oi_z", "derivatives"), FeatureAxis("flow_z", "flow")],
            regimes=["BULL", "BEAR"], trained_until=CUTOFF,
            model_version="v-replay-future-observation",
        )
