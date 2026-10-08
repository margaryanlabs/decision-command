"""Purged rolling-origin regime-label research on genuinely as-of data.

NO production strategy authority. Each fold refits only on previously
available historical labels and feature vintages. All folds are evaluated on
later, strictly ordered observations. This is *not* a PnL or trade-edge test.
"""
from __future__ import annotations

from dataclasses import dataclass
from datetime import timedelta
from enum import StrEnum
from math import isfinite
from typing import Sequence

from .belief_validation import (
    ResolvedRegimeCase, validate_shadow_regime_forecasts,
)
from .market_belief import (
    FeatureAxis, LabelledState, ObservedFeature, fit_shadow_regime_model,
    filter_shadow_belief,
)

RESEARCH_STATUS = "SHADOW"
PRODUCTION_DECISION_AUTHORITY = False


class WalkForwardState(StrEnum):
    DESCRIPTIVE_FOLDS_ONLY = "DESCRIPTIVE_FOLDS_ONLY"
    INSUFFICIENT_USABLE_FOLDS = "INSUFFICIENT_USABLE_FOLDS"


@dataclass(frozen=True, slots=True)
class BeliefFold:
    fold: int
    training_cutoff: str
    first_test_at: str
    last_test_at: str
    training_labels: int
    candidate_predictions: int
    eligible_next_step_predictions: int
    scored_predictions: int
    missing_forecasts: int
    model_brier: float | None
    baseline_brier: float | None
    brier_improvement: float | None
    model_log_loss: float | None
    baseline_log_loss: float | None
    status: str
    reason: str = ""
    state_aware_markov_brier: float | None = None
    model_vs_state_aware_improvement: float | None = None


@dataclass(frozen=True, slots=True)
class BeliefWalkForwardReport:
    state: WalkForwardState
    instrument_id: str
    horizon: str
    registered_regimes: tuple[str, ...]
    attempted_folds: int
    scored_folds: int
    scored_predictions: int
    weighted_brier_improvement: float | None
    folds: tuple[BeliefFold, ...]
    research_status: str = RESEARCH_STATUS
    calibration_certified: bool = False
    production_decision_authority: bool = False
    weighted_brier_improvement_vs_state_aware: float | None = None


def run_purged_belief_walkforward(
    *, instrument_id: str, rows: Sequence[LabelledState],
    horizon: str, axes: Sequence[FeatureAxis], regimes: Sequence[str],
    horizon_seconds: int, evaluation_cutoff,
    minimum_training_rows: int = 100,
    testing_rows_per_fold: int = 40,
    purge_seconds: int = 600,
    minimum_usable_folds: int = 2,
    maximum_evidence_age_seconds: float = 30.0,
) -> BeliefWalkForwardReport:
    """Run sequential unfitted-later folds with explicit censoring and purge.

    A test prediction for state at t is compared to a same-episode regime at
    t+step, if the future regime label was later observed/resolved. The
    current state label itself is NEVER an outcome for its own prediction.
    """
    if not instrument_id.strip() or not horizon.strip():
        raise ValueError("instrument and horizon required")
    if horizon_seconds <= 0 or minimum_training_rows < 20 or testing_rows_per_fold < 2:
        raise ValueError("valid horizon and fold sample floors required")
    if purge_seconds < horizon_seconds or minimum_usable_folds < 1:
        raise ValueError("purge must cover at least one forecast horizon")
    if not isfinite(maximum_evidence_age_seconds) or maximum_evidence_age_seconds <= 0:
        raise ValueError("positive evidence freshness cap required")
    if evaluation_cutoff.tzinfo is None or evaluation_cutoff.utcoffset() is None:
        raise ValueError("evaluation cutoff must be timezone-aware")
    fixed_regimes = tuple(regimes)
    if len(fixed_regimes) < 2 or len(set(fixed_regimes)) != len(fixed_regimes):
        raise ValueError("pre-registered exclusive regime taxonomy required")
    if not axes or len({axis.name for axis in axes}) != len(axes):
        raise ValueError("pre-registered distinct research features required")
    ordered = tuple(sorted(rows, key=lambda row: (row.observed_at, row.episode_id)))
    times = [row.observed_at for row in ordered]
    if len(set(times)) != len(times):
        raise ValueError("simultaneous regime observations cannot share one instrument/horizon series")
    if any(row.horizon != horizon or row.regime not in fixed_regimes for row in ordered):
        raise ValueError("data version/horizon does not match registered experiment")
    if any(row.observed_at > evaluation_cutoff or row.available_at > evaluation_cutoff for row in ordered):
        raise ValueError("rows beyond frozen evaluation cutoff cannot be used")
    folds = []
    for fold_idx, start_idx in enumerate(
        range(minimum_training_rows, max(minimum_training_rows, len(ordered) - 1), testing_rows_per_fold)
    ):
        test_rows = ordered[start_idx : start_idx + testing_rows_per_fold]
        if len(test_rows) < 2:
            continue
        first_at = test_rows[0].observed_at
        train_cutoff = first_at - timedelta(seconds=purge_seconds)
        training = [
            row for row in ordered[:start_idx]
            if row.available_at <= train_cutoff and row.observed_at <= train_cutoff
        ]
        common = dict(
            fold=fold_idx, training_cutoff=train_cutoff.isoformat(),
            first_test_at=first_at.isoformat(),
            last_test_at=test_rows[-1].observed_at.isoformat(),
            training_labels=len(training),
            candidate_predictions=len(test_rows),
        )
        if len(training) < minimum_training_rows:
            folds.append(BeliefFold(
                **common, eligible_next_step_predictions=0, scored_predictions=0,
                missing_forecasts=0, model_brier=None, baseline_brier=None,
                brier_improvement=None, model_log_loss=None, baseline_log_loss=None,
                status="BLOCKED_TRAINING_WINDOW", reason="INSUFFICIENT_PURGED_HISTORY",
            ))
            continue
        try:
            model = fit_shadow_regime_model(
                training, horizon=horizon, step_seconds=horizon_seconds,
                axes=axes, regimes=fixed_regimes, trained_until=train_cutoff,
                model_version=f"purged-shadow:{instrument_id}:{horizon}:fold-{fold_idx}",
            )
        except ValueError:
            folds.append(BeliefFold(
                **common, eligible_next_step_predictions=0, scored_predictions=0,
                missing_forecasts=0, model_brier=None, baseline_brier=None,
                brier_improvement=None, model_log_loss=None, baseline_log_loss=None,
                status="BLOCKED_FIT", reason="INSUFFICIENT_REGIME_SUPPORT_OR_PROVENANCE",
            ))
            continue

        resolved: list[ResolvedRegimeCase] = []
        eligible = 0
        for offset, row in enumerate(test_rows):
            index = start_idx + offset
            if index + 1 >= len(ordered):
                continue
            next_row = ordered[index + 1]
            if next_row.episode_id != row.episode_id:
                continue
            seconds = (next_row.observed_at - row.observed_at).total_seconds()
            if abs(seconds - horizon_seconds) > min(60.0, horizon_seconds * 0.25):
                continue
            if next_row.available_at > evaluation_cutoff:
                continue
            eligible += 1
            evidence = []
            for axis in axes:
                value = row.features.get(axis.name)
                if value is None:
                    continue
                if axis.name not in row.feature_observed_at or axis.name not in row.feature_available_at:
                    raise ValueError("as-of testing feature lacks original timestamp lineage")
                if not row.feature_lineage.get(axis.name, "").strip():
                    raise ValueError("as-of testing feature lacks source lineage")
                evidence.append(ObservedFeature(
                    name=axis.name, value=value,
                    observed_at=row.feature_observed_at[axis.name],
                    available_at=row.feature_available_at[axis.name],
                    lineage_reference=row.feature_lineage[axis.name],
                ))
            belief = filter_shadow_belief(
                model, evidence, as_of=row.observed_at,
                max_age_seconds=maximum_evidence_age_seconds,
            )
            resolved.append(ResolvedRegimeCase(
                event_id=f"{instrument_id}:{horizon}:{row.observed_at.isoformat()}",
                instrument_id=instrument_id, episode_id=row.episode_id,
                forecast=belief, outcome_regime=next_row.regime,
                outcome_observed_at=next_row.observed_at,
                outcome_available_at=next_row.available_at,
                current_regime=(row.regime if row.available_at <= row.observed_at else None),
                current_regime_available_at=(row.available_at if row.available_at <= row.observed_at else None),
            ))
        if not resolved:
            folds.append(BeliefFold(
                **common, eligible_next_step_predictions=0, scored_predictions=0,
                missing_forecasts=0, model_brier=None, baseline_brier=None,
                brier_improvement=None, model_log_loss=None, baseline_log_loss=None,
                status="BLOCKED_NO_RESOLVED_OUTCOMES",
            ))
            continue
        measured = validate_shadow_regime_forecasts(
            model, resolved, evaluation_cutoff=evaluation_cutoff,
            minimum_scored=30,
            event_time_tolerance_seconds=min(60.0, horizon_seconds * 0.25),
        )
        folds.append(BeliefFold(
            **common, eligible_next_step_predictions=eligible,
            scored_predictions=measured.resolved_scored,
            missing_forecasts=measured.unavailable_forecasts,
            model_brier=measured.model_brier,
            baseline_brier=measured.prior_markov_baseline_brier,
            brier_improvement=measured.brier_improvement,
            model_log_loss=measured.model_log_loss,
            baseline_log_loss=measured.prior_markov_baseline_log_loss,
            status=measured.status.value,
            state_aware_markov_brier=measured.state_aware_markov_baseline_brier,
            model_vs_state_aware_improvement=measured.model_vs_state_aware_brier_improvement,
        ))

    all_scored = [row for row in folds if row.scored_predictions > 0]
    scored = [
        row for row in all_scored
        if row.status == "DESCRIPTIVE_UNCALIBRATED"
        and row.scored_predictions >= 30
    ]
    count = sum(row.scored_predictions for row in all_scored)
    qualified_count = sum(row.scored_predictions for row in scored)
    enough_folds = len(scored) >= minimum_usable_folds
    improvement = (
        sum(row.scored_predictions * row.brier_improvement for row in scored) / qualified_count
        if enough_folds and qualified_count else None
    )
    stronger_comparisons_complete = enough_folds and all(
        fold.model_vs_state_aware_improvement is not None for fold in scored
    )
    stronger_improvement = (
        sum(fold.scored_predictions * fold.model_vs_state_aware_improvement
            for fold in scored) / qualified_count
        if stronger_comparisons_complete and qualified_count else None
    )
    return BeliefWalkForwardReport(
        state=(WalkForwardState.DESCRIPTIVE_FOLDS_ONLY
               if enough_folds else WalkForwardState.INSUFFICIENT_USABLE_FOLDS),
        instrument_id=instrument_id, horizon=horizon,
        registered_regimes=fixed_regimes, attempted_folds=len(folds),
        scored_folds=len(scored), scored_predictions=count,
        weighted_brier_improvement=improvement, folds=tuple(folds),
        weighted_brier_improvement_vs_state_aware=stronger_improvement,
    )
