"""Offline, outcome-resolved shadow validation for the VETO regime-belief model.

Brier/log losses score future *observed labelled regime outcomes* using
pre-existing forecasts. They DO NOT certify calibrated probabilities or live
trading edge. Evaluate only pre-registered, point-in-time test folds; no online
learning, execution, risk or public probability authority is granted.
"""
from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from enum import StrEnum
from math import isfinite, log
from typing import Sequence

from .market_belief import BeliefStatus, RegimeBelief, RegimeBeliefModel

RESEARCH_STATUS = "SHADOW"
PRODUCTION_DECISION_AUTHORITY = False


class ValidationStatus(StrEnum):
    DESCRIPTIVE_UNCALIBRATED = "DESCRIPTIVE_UNCALIBRATED"
    INSUFFICIENT_RESOLVED_SAMPLE = "INSUFFICIENT_RESOLVED_SAMPLE"


@dataclass(frozen=True)
class ResolvedRegimeCase:
    event_id: str
    forecast: RegimeBelief
    outcome_regime: str
    outcome_observed_at: datetime
    outcome_available_at: datetime
    instrument_id: str = ""
    episode_id: str = ""
    current_regime: str | None = None
    current_regime_available_at: datetime | None = None


@dataclass(frozen=True)
class ReliabilityBucket:
    lower_strength: float
    upper_strength: float
    sample_size: int
    mean_model_strength: float | None
    observed_top_label_frequency: float | None


@dataclass(frozen=True)
class BeliefValidationReport:
    status: ValidationStatus
    model_version: str
    horizon: str
    attempted_cases: int
    resolved_scored: int
    unavailable_forecasts: int
    observed_forecast_coverage: float
    model_brier: float | None
    prior_markov_baseline_brier: float | None
    model_log_loss: float | None
    prior_markov_baseline_log_loss: float | None
    brier_improvement: float | None
    reliability_buckets: tuple[ReliabilityBucket, ...]
    research_status: str = RESEARCH_STATUS
    production_decision_authority: bool = False
    calibration_certified: bool = False
    state_aware_markov_baseline_brier: float | None = None
    state_aware_markov_baseline_log_loss: float | None = None
    model_vs_state_aware_brier_improvement: float | None = None
    state_aware_baseline_coverage: float = 0.0


def validate_shadow_regime_forecasts(
    model: RegimeBeliefModel,
    cases: Sequence[ResolvedRegimeCase],
    *,
    evaluation_cutoff: datetime,
    minimum_scored: int = 30,
    event_time_tolerance_seconds: float = 60.0,
) -> BeliefValidationReport:
    """Score held-out, one-step regime labels against a naive Markov prior.

    Future/unresolved outcomes are excluded. Duplicate event IDs, post-outcome
    forecasts, crossed model versions, wrong labels/horizons, or incorrectly
    timed targets fail closed rather than producing plausible statistics.
    Missing forecasts count against real-world coverage.
    """
    _aware(evaluation_cutoff, "evaluation_cutoff")
    if minimum_scored < 5:
        raise ValueError("minimum_scored must be at least five")
    if not isfinite(event_time_tolerance_seconds) or event_time_tolerance_seconds < 0:
        raise ValueError("invalid event time tolerance")
    if evaluation_cutoff <= model.trained_until:
        raise ValueError("evaluation cutoff must follow training cutoff")

    seen = set()
    seen_observations = set()
    usable: list[ResolvedRegimeCase] = []
    absent = 0
    for case in cases:
        if not case.event_id.strip() or case.event_id in seen:
            raise ValueError("unique event IDs are required")
        if not case.instrument_id.strip() or not case.episode_id.strip():
            raise ValueError("instrument_id and episode_id are required for out-of-sample evaluation")
        seen.add(case.event_id)
        forecast = case.forecast
        # Duplicating a single decision-time prediction under many event IDs
        # creates imaginary sample size and spuriously narrow validation error.
        observation_key = (case.instrument_id, case.episode_id, forecast.as_of, forecast.horizon)
        if observation_key in seen_observations:
            raise ValueError("duplicate instrument/episode/forecast timestamp")
        seen_observations.add(observation_key)
        if forecast.model_version != model.model_version or forecast.horizon != model.horizon:
            raise ValueError("mixed model version/horizon")
        _aware(forecast.as_of, "forecast as_of")
        _aware(case.outcome_observed_at, "outcome observed_at")
        _aware(case.outcome_available_at, "outcome available_at")
        if forecast.as_of <= model.trained_until:
            raise ValueError("forecast generated inside its own training period")
        if forecast.as_of > evaluation_cutoff:
            raise ValueError("future forecast cannot enter evaluation window")
        if forecast.production_decision_authority:
            raise ValueError("production-authorized forecasts are not research evidence")
        if forecast.calibration_status != model.calibration_status:
            raise ValueError("forecast and model calibration status mismatch")
        if case.outcome_observed_at <= forecast.as_of:
            raise ValueError("forecast must precede observed outcome")
        if case.outcome_available_at < case.outcome_observed_at:
            raise ValueError("outcome label cannot be available before observation")
        if case.outcome_regime not in model.regimes:
            raise ValueError("outcome label not in frozen model taxonomy")
        if case.current_regime is not None:
            if case.current_regime not in model.regimes or case.current_regime_available_at is None:
                raise ValueError("current regime requires registered label and historical availability")
            _aware(case.current_regime_available_at, "current regime available_at")
            if case.current_regime_available_at > forecast.as_of:
                raise ValueError("current regime label was unavailable at forecast time")
        if abs((case.outcome_observed_at - forecast.as_of).total_seconds() - model.step_seconds) > event_time_tolerance_seconds:
            raise ValueError("realized label horizon does not match forecast")
        if case.outcome_available_at > evaluation_cutoff:
            # An unresolved label must never leak into the scored history.
            continue
        if forecast.status is BeliefStatus.UNAVAILABLE_NO_FRESH_EVIDENCE:
            absent += 1
            continue
        if forecast.status is not BeliefStatus.MODEL_IMPLIED_SHADOW:
            raise ValueError("unknown research forecast status")
        weights = dict(forecast.regime_weights)
        if set(weights) != set(model.regimes) or any(
            not isfinite(v) or v < 0 or v > 1 for v in weights.values()
        ) or abs(sum(weights.values()) - 1) > 1e-6:
            raise ValueError("invalid forecast model weights")
        usable.append(case)

    scored = len(usable)
    attempted = scored + absent
    prior_next = [
        sum(model.initial_weights[i] * model.transition_weights[i][j]
            for i in range(len(model.regimes)))
        for j in range(len(model.regimes))
    ]
    if scored == 0:
        return BeliefValidationReport(
            status=ValidationStatus.INSUFFICIENT_RESOLVED_SAMPLE,
            model_version=model.model_version, horizon=model.horizon,
            attempted_cases=attempted, resolved_scored=0,
            unavailable_forecasts=absent, observed_forecast_coverage=0.0,
            model_brier=None, prior_markov_baseline_brier=None,
            model_log_loss=None, prior_markov_baseline_log_loss=None,
            brier_improvement=None, reliability_buckets=(),
        )
    brier_model = 0.0
    brier_baseline = 0.0
    log_model = 0.0
    log_baseline = 0.0
    state_brier = 0.0
    state_log_loss = 0.0
    state_count = 0
    # Exact counts, averages and hit frequencies: descriptive, never
    # suggest a bucket is an empirical calibration certificate.
    buckets = [dict(n=0, strength=0.0, hits=0) for _ in range(5)]
    for case in usable:
        posterior = dict(case.forecast.regime_weights)
        forecast_next = [
            sum(posterior[model.regimes[i]] * model.transition_weights[i][j]
                for i in range(len(model.regimes)))
            for j in range(len(model.regimes))
        ]
        true_index = model.regimes.index(case.outcome_regime)
        brier_model += sum((p - float(j == true_index)) ** 2 for j, p in enumerate(forecast_next))
        brier_baseline += sum((p - float(j == true_index)) ** 2 for j, p in enumerate(prior_next))
        log_model -= log(max(1e-12, forecast_next[true_index]))
        log_baseline -= log(max(1e-12, prior_next[true_index]))
        if case.current_regime is not None:
            # Stronger naive baseline: *observed* current regime -> the
            # training-only empirical Markov transition row. Never use
            # current-regime labels published after the forecast cutoff.
            prior_state = model.regimes.index(case.current_regime)
            row_baseline = model.transition_weights[prior_state]
            state_brier += sum((p - float(j == true_index)) ** 2 for j, p in enumerate(row_baseline))
            state_log_loss -= log(max(1e-12, row_baseline[true_index]))
            state_count += 1
        top = max(range(len(forecast_next)), key=lambda j: forecast_next[j])
        confidence = forecast_next[top]
        k = min(4, int(confidence * 5))
        bucket = buckets[k]
        bucket["n"] += 1
        bucket["strength"] += confidence
        bucket["hits"] += int(top == true_index)
    reliability = tuple(
        ReliabilityBucket(
            lower_strength=i / 5,
            upper_strength=(i + 1) / 5,
            sample_size=bucket["n"],
            mean_model_strength=(bucket["strength"] / bucket["n"] if bucket["n"] else None),
            observed_top_label_frequency=(bucket["hits"] / bucket["n"] if bucket["n"] else None),
        )
        for i, bucket in enumerate(buckets)
    )
    brier_model /= scored
    brier_baseline /= scored
    return BeliefValidationReport(
        status=ValidationStatus.DESCRIPTIVE_UNCALIBRATED if scored >= minimum_scored
        else ValidationStatus.INSUFFICIENT_RESOLVED_SAMPLE,
        model_version=model.model_version, horizon=model.horizon,
        attempted_cases=attempted, resolved_scored=scored,
        unavailable_forecasts=absent,
        observed_forecast_coverage=scored / attempted,
        model_brier=brier_model,
        prior_markov_baseline_brier=brier_baseline,
        model_log_loss=log_model / scored,
        prior_markov_baseline_log_loss=log_baseline / scored,
        brier_improvement=brier_baseline - brier_model,
        reliability_buckets=reliability,
        state_aware_markov_baseline_brier=(state_brier / state_count if state_count == scored else None),
        state_aware_markov_baseline_log_loss=(state_log_loss / state_count if state_count == scored else None),
        model_vs_state_aware_brier_improvement=(state_brier / state_count - brier_model
                                                 if state_count == scored else None),
        state_aware_baseline_coverage=state_count / scored,
    )


def _aware(value: datetime, name: str) -> None:
    if value.tzinfo is None or value.utcoffset() is None:
        raise ValueError(f"{name} must be timezone-aware")
