from __future__ import annotations

from dataclasses import replace
from datetime import datetime, timedelta, timezone

import pytest

from veto_intelligence.belief_validation import (
    PRODUCTION_DECISION_AUTHORITY,
    ResolvedRegimeCase,
    ValidationStatus,
    validate_shadow_regime_forecasts,
)
from veto_intelligence.market_belief import (
    BeliefStatus,
    FeatureAxis,
    RegimeBelief,
    RegimeBeliefModel,
)

NOW = datetime(2026, 10, 8, 12, tzinfo=timezone.utc)


def model():
    return RegimeBeliefModel(
        horizon="5m", step_seconds=300, regimes=("BULL", "BEAR"),
        axes=(FeatureAxis("flow", "flow"),),
        initial_weights=(0.5, 0.5),
        transition_weights=((0.9, 0.1), (0.1, 0.9)),
        emission_means=((1.0,), (-1.0,)),
        emission_variances=((0.3,), (0.3,)),
        sample_counts=(50, 50), transition_counts=(40, 40),
        trained_until=NOW - timedelta(days=1),
        model_version="frozen-shadow-v1",
    )


def forecast(*, as_of=NOW, available=True):
    return RegimeBelief(
        status=BeliefStatus.MODEL_IMPLIED_SHADOW if available else BeliefStatus.UNAVAILABLE_NO_FRESH_EVIDENCE,
        horizon="5m", as_of=as_of, model_version="frozen-shadow-v1",
        regime_weights=(("BULL", 0.95), ("BEAR", 0.05)) if available else (),
        leading_regime="BULL" if available else None,
        strength_index=0.95 if available else None,
        model_entropy_index=0.3 if available else None,
        evidence_coverage_index=1.0 if available else 0.0,
        used_features=("flow",) if available else (),
        missing_domains=() if available else ("flow",),
        latest_observed_at=as_of if available else None,
        latest_available_at=as_of if available else None,
    )


def cases(n=35):
    return [
        ResolvedRegimeCase(
            event_id=f"e{i}",
            instrument_id="BTCUSDT",
            episode_id="synthetic-separated-five-minute-episode",
            forecast=forecast(as_of=NOW + timedelta(minutes=5*i)),
            outcome_regime="BULL",
            outcome_observed_at=NOW + timedelta(minutes=5*(i+1)),
            outcome_available_at=NOW + timedelta(minutes=5*(i+1), seconds=1),
            current_regime="BULL",
            current_regime_available_at=NOW + timedelta(minutes=5*i),
        )
        for i in range(n)
    ]


def score(rows, *, minimum=30):
    return validate_shadow_regime_forecasts(
        model(), rows, evaluation_cutoff=NOW + timedelta(days=1),
        minimum_scored=minimum,
    )


def test_holdout_scores_are_descriptive_not_calibration_certificate():
    result = score(cases())
    assert result.status is ValidationStatus.DESCRIPTIVE_UNCALIBRATED
    assert result.model_brier < result.prior_markov_baseline_brier
    assert result.model_log_loss < result.prior_markov_baseline_log_loss
    assert result.brier_improvement > 0
    assert result.calibration_certified is False
    assert result.production_decision_authority is False
    assert sum(x.sample_size for x in result.reliability_buckets) == 35


def test_missing_forecasts_reduce_coverage_instead_of_inventing_predictions():
    rows = cases()
    rows[0] = replace(rows[0], forecast=forecast(available=False))
    result = score(rows)
    assert result.resolved_scored == 34
    assert result.unavailable_forecasts == 1
    assert result.attempted_cases == 35
    assert result.observed_forecast_coverage == pytest.approx(34/35)


def test_future_outcome_unavailable_at_cutoff_is_not_scored():
    rows = cases()
    rows[-1] = replace(
        rows[-1], outcome_available_at=NOW + timedelta(days=2)
    )
    report = score(rows)
    assert report.resolved_scored == 34
    assert report.attempted_cases == 34


def test_too_few_cases_are_not_claimed_as_reliable():
    result = score(cases(4))
    assert result.status is ValidationStatus.INSUFFICIENT_RESOLVED_SAMPLE
    assert result.calibration_certified is False
    assert result.resolved_scored == 4


def test_no_scored_case_returns_explicitly_unavailable_scores():
    result = score([])
    assert result.status is ValidationStatus.INSUFFICIENT_RESOLVED_SAMPLE
    assert result.model_brier is None
    assert result.observed_forecast_coverage == 0.0


def test_duplicate_event_ids_are_rejected():
    rows = cases(2)
    rows[1] = replace(rows[1], event_id=rows[0].event_id)
    with pytest.raises(ValueError, match="unique event IDs"):
        score(rows)


def test_timing_mismatch_fails_closed():
    rows = cases(2)
    rows[0] = replace(rows[0], outcome_observed_at=NOW + timedelta(hours=1))
    with pytest.raises(ValueError, match="horizon"):
        score(rows)


def test_historical_future_training_leakage_is_rejected():
    rows = cases(2)
    rows[0] = replace(
        rows[0], forecast=forecast(as_of=NOW - timedelta(days=2)),
        outcome_observed_at=NOW - timedelta(days=2) + timedelta(minutes=5),
        outcome_available_at=NOW - timedelta(days=2) + timedelta(minutes=5, seconds=1)
    )
    with pytest.raises(ValueError, match="training"):
        score(rows)


def test_mixed_model_version_cannot_be_backtested_together():
    rows = cases(2)
    rows[0] = replace(rows[0], forecast=replace(rows[0].forecast, model_version="new-unreviewed"))
    with pytest.raises(ValueError, match="mixed model"):
        score(rows)


def test_never_grants_production_execution_authority():
    assert PRODUCTION_DECISION_AUTHORITY is False


def test_repeated_same_forecast_time_cannot_multiply_sample_size():
    rows = cases(2)
    rows[1] = replace(rows[1], forecast=rows[0].forecast)
    with pytest.raises(ValueError, match="duplicate instrument/episode/forecast timestamp"):
        score(rows)


def test_same_time_distinct_instruments_is_not_a_duplicate():
    rows = cases(2)
    rows[1] = replace(rows[1], forecast=rows[0].forecast, instrument_id="ETHUSDT",
                      outcome_observed_at=rows[0].outcome_observed_at,
                      outcome_available_at=rows[0].outcome_available_at)
    assert score(rows).resolved_scored == 2


def test_absent_instrument_or_episode_identity_rejected():
    rows = cases(1)
    rows[0] = replace(rows[0], instrument_id="")
    with pytest.raises(ValueError, match="instrument_id and episode_id"):
        score(rows)


def test_stronger_state_aware_baseline_can_beat_the_new_model():
    # Model-implied current BULL weight 0.95 becomes ~0.86 next step.
    # Knowing the CURRENT label exactly yields the training-only Markov
    # BULL transition row (0.9), a stronger baseline in this example.
    result = score(cases())
    assert result.state_aware_baseline_coverage == pytest.approx(1.0)
    assert result.state_aware_markov_baseline_brier is not None
    assert result.model_vs_state_aware_brier_improvement < 0
    assert result.model_brier > result.state_aware_markov_baseline_brier


def test_future_available_current_state_cannot_be_used_as_baseline():
    rows = cases(1)
    rows[0] = replace(rows[0],
                      current_regime_available_at=rows[0].forecast.as_of + timedelta(seconds=1))
    with pytest.raises(ValueError, match="unavailable at forecast time"):
        score(rows)


def test_missing_current_state_reports_no_stronger_baseline_claim():
    rows = cases(10)
    rows[0] = replace(rows[0], current_regime=None, current_regime_available_at=None)
    result = score(rows)
    assert result.state_aware_baseline_coverage == pytest.approx(0.9)
    assert result.model_vs_state_aware_brier_improvement is None
