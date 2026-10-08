from __future__ import annotations

from dataclasses import replace
from datetime import datetime, timedelta, timezone

import pytest

from veto_intelligence.belief_walkforward import (
    PRODUCTION_DECISION_AUTHORITY,
    WalkForwardState,
    run_purged_belief_walkforward,
)
from veto_intelligence.market_belief import FeatureAxis, LabelledState

START = datetime(2026, 10, 1, tzinfo=timezone.utc)
AXES = (FeatureAxis("momentum", "price"), FeatureAxis("funding", "derivatives"))


def history(size=340):
    rows = []
    for index in range(size):
        observed = START + timedelta(minutes=5 * index)
        label = "BULL" if index % 60 < 30 else "BEAR"
        regime_value = 1.0 if label == "BULL" else -1.0
        feature_observed_at = observed - timedelta(seconds=2)
        values = {
            "momentum": regime_value + (index % 5) * 0.01,
            "funding": regime_value * 0.6 + (index % 7) * 0.01,
        }
        rows.append(LabelledState(
            episode_id="BTCUSDT:continuous-research-episode",
            regime=label, horizon="5m", observed_at=observed,
            available_at=observed, features=values,
            feature_observed_at={axis.name: feature_observed_at for axis in AXES},
            feature_available_at={axis.name: observed for axis in AXES},
            feature_lineage={
                axis.name: f"canonical:BTCUSDT:{index}:{axis.name}"
                for axis in AXES
            },
        ))
    return rows


def run(rows):
    return run_purged_belief_walkforward(
        instrument_id="BTCUSDT", rows=rows,
        horizon="5m", axes=AXES, regimes=("BULL", "BEAR"),
        horizon_seconds=300, evaluation_cutoff=START + timedelta(days=3),
        minimum_training_rows=100, testing_rows_per_fold=40,
        purge_seconds=600, minimum_usable_folds=2,
    )


def test_rolling_origin_reports_uncalibrated_holdout_not_pnl():
    result = run(history())
    assert result.state is WalkForwardState.DESCRIPTIVE_FOLDS_ONLY
    assert result.scored_folds >= 2
    assert result.scored_predictions > 0
    assert result.weighted_brier_improvement is not None
    assert result.weighted_brier_improvement_vs_state_aware is not None
    assert result.calibration_certified is False
    assert result.production_decision_authority is False
    assert all(fold.training_cutoff < fold.first_test_at for fold in result.folds)


def test_without_samples_research_does_not_claim_forecasting_skill():
    result = run(history(25))
    assert result.state is WalkForwardState.INSUFFICIENT_USABLE_FOLDS
    assert result.scored_predictions == 0
    assert result.weighted_brier_improvement is None


def test_regime_taxonomy_must_be_preregistered_not_learned_from_future():
    with pytest.raises(ValueError, match="taxonomy"):
        run_purged_belief_walkforward(
            instrument_id="BTCUSDT", rows=history(),
            horizon="5m", axes=AXES, regimes=("BULL",),
            horizon_seconds=300, evaluation_cutoff=START + timedelta(days=3),
        )


def test_purge_must_cover_forecast_horizon():
    with pytest.raises(ValueError, match="purge"):
        run_purged_belief_walkforward(
            instrument_id="BTCUSDT", rows=history(),
            horizon="5m", axes=AXES, regimes=("BULL", "BEAR"),
            horizon_seconds=300, purge_seconds=60,
            evaluation_cutoff=START + timedelta(days=3),
        )


def test_future_dated_labels_cannot_enter_frozen_evaluation():
    rows = history()
    rows[-1] = replace(rows[-1], available_at=START + timedelta(days=4))
    with pytest.raises(ValueError, match="frozen evaluation cutoff"):
        run(rows)


def test_replay_refuses_missing_original_observation_time():
    rows = history()
    rows[150] = replace(rows[150], feature_observed_at={})
    with pytest.raises(ValueError, match="original timestamp lineage"):
        run(rows)


def test_simultaneous_duplicates_are_rejected():
    rows = history()
    rows[150] = replace(rows[150], observed_at=rows[149].observed_at)
    with pytest.raises(ValueError, match="simultaneous"):
        run(rows)


def test_execution_authority_remains_disabled():
    assert PRODUCTION_DECISION_AUTHORITY is False
