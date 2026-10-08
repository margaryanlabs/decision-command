"""Point-in-time, complete-overlap error correlation for independent-evidence research.

Raw agreement is not independent confirmation. This module estimates the
correlation of *resolved forecast errors*, with strict as-of and model version
guards. It returns unavailable, not fake independence, when overlap is too low.
It does not change public confidence, admission, trade sizing or execution.
"""
from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from enum import StrEnum
from math import isfinite, sqrt
from typing import Mapping, Sequence

from .market_cognition import effective_independent_evidence

RESEARCH_STATUS = "SHADOW"
PRODUCTION_DECISION_AUTHORITY = False


class ErrorEvidenceStatus(StrEnum):
    OBSERVED_SHADOW = "OBSERVED_SHADOW"
    INSUFFICIENT_OVERLAP = "INSUFFICIENT_OVERLAP"
    DEGENERATE_ERRORS = "DEGENERATE_ERRORS"


@dataclass(frozen=True)
class ResolvedForecast:
    event_id: str
    model_id: str
    model_version: str
    horizon: str
    forecast_return_bps: float
    realized_return_bps: float
    issued_at: datetime
    outcome_available_at: datetime


@dataclass(frozen=True)
class ErrorEvidenceResult:
    status: ErrorEvidenceStatus
    models: tuple[str, ...]
    model_versions: Mapping[str, str]
    sample_size: int
    minimum_required: int
    effective_independent_evidence: float | None
    independence_ratio: float | None
    shrinkage: float
    error_correlation: tuple[tuple[float, ...], ...] | None
    latest_resolved_at: datetime | None
    production_decision_authority: bool = False


def estimate_error_independence(
    forecasts: Sequence[ResolvedForecast],
    *,
    model_weights: Mapping[str, float],
    horizon: str,
    as_of: datetime,
    minimum_overlap: int = 20,
    shrinkage: float = 0.20,
) -> ErrorEvidenceResult:
    """Estimate a PSD correlation matrix using only complete-case resolved errors.

    The full intersection of event IDs is used for *every* pair, avoiding
    non-PSD pairwise-deletion matrices. A shrinkage-to-identity regularization
    stays PSD and stabilizes the small-sample estimator. Only one model version
    per model may be present; version changes require a fresh ledger.
    """
    _aware(as_of, "as_of")
    if not horizon.strip():
        raise ValueError("explicit horizon required")
    if minimum_overlap < 3:
        raise ValueError("minimum_overlap must be at least three")
    if not isfinite(shrinkage) or not 0 <= shrinkage <= 1:
        raise ValueError("shrinkage must be in [0, 1]")
    models = tuple(sorted(model_weights))
    if not models:
        raise ValueError("model_weights must not be empty")
    if any(not model_id.strip() for model_id in models):
        raise ValueError("model ids must be nonempty")
    weights = []
    for model in models:
        weight = model_weights[model]
        if not isfinite(weight) or weight < 0:
            raise ValueError("model weights must be finite and nonnegative")
        weights.append(weight)
    if sum(weights) <= 0:
        raise ValueError("at least one positive model weight required")

    # Validate input timestamps, but never let a future-labelled model
    # version affect historical as-of eligibility (that is look-ahead).
    events: dict[str, dict[str, ResolvedForecast]] = {}
    versions: dict[str, str] = {}
    for item in forecasts:
        if item.model_id not in model_weights:
            continue
        if not item.event_id.strip() or not item.model_version.strip():
            raise ValueError("event ID and model version must be nonempty")
        if item.horizon != horizon:
            raise ValueError("mixed outcome horizons are forbidden")
        _aware(item.issued_at, "issued_at")
        _aware(item.outcome_available_at, "outcome_available_at")
        if item.outcome_available_at < item.issued_at:
            raise ValueError("outcome cannot be available before forecast")
        if not (isfinite(item.forecast_return_bps) and isfinite(item.realized_return_bps)):
            raise ValueError("forecasts and outcomes must be finite")
        # No unresolved or future-labelled event may enter the training
        # history OR decide which model version was known at this cutoff.
        if item.outcome_available_at > as_of or item.issued_at > as_of:
            continue
        previous = versions.setdefault(item.model_id, item.model_version)
        if previous != item.model_version:
            raise ValueError("mixed model versions invalidate error-history comparisons")
        by_model = events.setdefault(item.event_id, {})
        if item.model_id in by_model:
            raise ValueError("duplicate model/event forecast")
        if by_model:
            reference = next(iter(by_model.values()))
            if (
                item.realized_return_bps != reference.realized_return_bps
                or item.outcome_available_at != reference.outcome_available_at
            ):
                raise ValueError("models disagree on same-event resolved outcome or label availability")
        by_model[item.model_id] = item

    complete = [
        events[event_id] for event_id in sorted(events)
        if len(events[event_id]) == len(models)
    ]
    size = len(complete)
    latest_resolved = max(
        (row[models[0]].outcome_available_at for row in complete),
        default=None,
    )
    common = dict(
        models=models, model_versions=versions, sample_size=size,
        minimum_required=minimum_overlap, shrinkage=shrinkage,
        latest_resolved_at=latest_resolved,
    )
    if size < minimum_overlap:
        return ErrorEvidenceResult(
            status=ErrorEvidenceStatus.INSUFFICIENT_OVERLAP,
            effective_independent_evidence=None, independence_ratio=None,
            error_correlation=None, **common,
        )

    residuals = [
        [
            row[model].forecast_return_bps - row[model].realized_return_bps
            for row in complete
        ]
        for model in models
    ]
    centered = []
    norms = []
    for values in residuals:
        mean = sum(values) / size
        c = [value - mean for value in values]
        norm = sqrt(sum(value * value for value in c))
        if norm <= 1e-12:
            return ErrorEvidenceResult(
                status=ErrorEvidenceStatus.DEGENERATE_ERRORS,
                effective_independent_evidence=None, independence_ratio=None,
                error_correlation=None, **common,
            )
        centered.append(c)
        norms.append(norm)

    matrix: list[list[float]] = []
    for i in range(len(models)):
        row = []
        for j in range(len(models)):
            if i == j:
                row.append(1.0)
                continue
            empirical = sum(a * b for a, b in zip(centered[i], centered[j], strict=True))
            empirical /= norms[i] * norms[j]
            row.append((1 - shrinkage) * max(-1.0, min(1.0, empirical)))
        matrix.append(row)
    correlation = tuple(tuple(row) for row in matrix)
    independence = effective_independent_evidence(weights, correlation)
    return ErrorEvidenceResult(
        status=ErrorEvidenceStatus.OBSERVED_SHADOW,
        effective_independent_evidence=independence.effective_independent_evidence,
        independence_ratio=independence.independence_ratio,
        error_correlation=correlation,
        **common,
    )


def _aware(value: datetime, label: str) -> None:
    if value.tzinfo is None or value.utcoffset() is None:
        raise ValueError(f"{label} must be timezone aware")
