from __future__ import annotations

from collections import Counter
from dataclasses import dataclass
from datetime import datetime, timezone
from math import isfinite, sqrt
from statistics import median
from typing import Iterable, Mapping


SIMILARITY_VERSION = "regime-similarity-v2"


@dataclass(slots=True, frozen=True)
class HistoricalState:
    state_id: str
    features: Mapping[str, float]
    regime_probabilities: Mapping[str, float]
    signed_outcome_bps: float
    mfe_bps: float
    mae_bps: float
    period: str
    observed_at: datetime | None = None
    outcome_available_at: datetime | None = None
    outcome_horizon: str | None = None
    calculation_version: str | None = None
    lineage_reference: str | None = None


@dataclass(slots=True, frozen=True)
class HistoricalAnalogue:
    state_id: str
    rank: int
    similarity: float
    period: str
    signed_outcome_bps: float
    mfe_bps: float
    mae_bps: float
    observed_at: datetime | None = None
    outcome_horizon: str | None = None
    calculation_version: str | None = None
    lineage_reference: str | None = None


@dataclass(slots=True, frozen=True)
class SimilarityResult:
    available: bool
    sample_size: int
    positive_rate: float | None
    negative_rate: float | None
    median_outcome_bps: float | None
    median_mfe_bps: float | None
    median_mae_bps: float | None
    expected_outcome_bps: float | None
    confidence: str
    average_similarity: float | None
    data_periods: tuple[str, ...]
    methodology_version: str = SIMILARITY_VERSION
    analogues: tuple[HistoricalAnalogue, ...] = ()
    suppression_reason: str | None = None
    unique_periods: int = 0
    descriptive_only: bool = True


def _utc(value: datetime) -> datetime:
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value.astimezone(timezone.utc)


def _finite_mapping(value: Mapping[str, float], keys: tuple[str, ...]) -> bool:
    for key in keys:
        raw = value.get(key, 0.0)
        if isinstance(raw, bool):
            return False
        try:
            number = float(raw)
        except (TypeError, ValueError):
            return False
        if not isfinite(number):
            return False
    return True


def _finite_outcome(row: HistoricalState) -> bool:
    values: list[float] = []
    for raw in (row.signed_outcome_bps, row.mfe_bps, row.mae_bps):
        if isinstance(raw, bool):
            return False
        try:
            value = float(raw)
        except (TypeError, ValueError):
            return False
        if not isfinite(value):
            return False
        values.append(value)
    return values[1] >= 0 and values[2] >= 0


def _cosine(left: Mapping[str, float], right: Mapping[str, float], keys: tuple[str, ...]) -> float:
    dot = sum(float(left.get(key, 0.0)) * float(right.get(key, 0.0)) for key in keys)
    left_norm = sqrt(sum(float(left.get(key, 0.0)) ** 2 for key in keys))
    right_norm = sqrt(sum(float(right.get(key, 0.0)) ** 2 for key in keys))
    if left_norm <= 0 or right_norm <= 0:
        return 0.0
    return max(-1.0, min(1.0, dot / (left_norm * right_norm)))


def _suppressed_result(
    sample_size: int,
    *,
    reason: str,
    average_similarity: float | None = None,
    periods: tuple[str, ...] = (),
) -> SimilarityResult:
    return SimilarityResult(
        False,
        sample_size,
        None,
        None,
        None,
        None,
        None,
        None,
        "INSUFFICIENT_SAMPLE" if reason in {"INSUFFICIENT_SAMPLE", "INSUFFICIENT_PERIOD_DIVERSITY"} else "UNAVAILABLE",
        average_similarity,
        periods,
        analogues=(),
        suppression_reason=reason,
        unique_periods=len(periods),
    )


def find_similar_states(
    current_features: Mapping[str, float],
    current_regimes: Mapping[str, float],
    history: Iterable[HistoricalState],
    *,
    feature_keys: tuple[str, ...],
    regime_keys: tuple[str, ...],
    minimum_sample: int = 30,
    top_k: int = 100,
    minimum_similarity: float = 0.60,
    analogue_limit: int = 5,
    as_of: datetime | None = None,
    minimum_unique_periods: int = 1,
) -> SimilarityResult:
    """Return descriptive comparable-state statistics without granting decision authority.

    Duplicate state identifiers are quarantined instead of deduplicated arbitrarily. When
    ``as_of`` is supplied, both the state observation and its outcome must have been available
    by that timestamp. Individual analogues are disclosed only after the aggregate sample and
    period-diversity gates pass, preventing a handful of attractive examples from being shown
    as evidence when the supporting history is too thin.
    """
    if minimum_sample < 1 or top_k < 1 or analogue_limit < 0 or minimum_unique_periods < 1:
        raise ValueError("similarity sample, top_k and period gates must be positive")
    if not -1.0 <= minimum_similarity <= 1.0:
        raise ValueError("minimum_similarity must be between -1 and 1")
    if not feature_keys or not regime_keys:
        return _suppressed_result(0, reason="MISSING_COMPARISON_AXES")
    if not _finite_mapping(current_features, feature_keys) or not _finite_mapping(current_regimes, regime_keys):
        return _suppressed_result(0, reason="INVALID_CURRENT_STATE")

    rows = tuple(history)
    id_counts = Counter(row.state_id for row in rows)
    cutoff = None if as_of is None else _utc(as_of)
    scored: list[tuple[float, HistoricalState]] = []
    for row in rows:
        if not row.state_id or id_counts[row.state_id] != 1:
            continue
        if not row.period or not _finite_outcome(row):
            continue
        if not _finite_mapping(row.features, feature_keys) or not _finite_mapping(row.regime_probabilities, regime_keys):
            continue
        if cutoff is not None:
            if row.observed_at is None or row.outcome_available_at is None:
                continue
            if _utc(row.observed_at) > cutoff or _utc(row.outcome_available_at) > cutoff:
                continue
        feature_similarity = _cosine(current_features, row.features, feature_keys)
        regime_similarity = _cosine(current_regimes, row.regime_probabilities, regime_keys)
        score = 0.70 * feature_similarity + 0.30 * regime_similarity
        if isfinite(score) and score >= minimum_similarity:
            scored.append((score, row))

    selected = sorted(scored, key=lambda item: (-item[0], item[1].state_id))[:top_k]
    periods = tuple(sorted({row.period for _, row in selected}))
    average_similarity = None if not selected else sum(score for score, _ in selected) / len(selected)
    if len(selected) < minimum_sample:
        return _suppressed_result(
            len(selected),
            reason="INSUFFICIENT_SAMPLE",
            average_similarity=average_similarity,
            periods=periods,
        )
    if len(periods) < minimum_unique_periods:
        return _suppressed_result(
            len(selected),
            reason="INSUFFICIENT_PERIOD_DIVERSITY",
            average_similarity=average_similarity,
            periods=periods,
        )

    weights = [max(0.0, score) for score, _ in selected]
    total_weight = sum(weights)
    expected = (
        sum(weight * row.signed_outcome_bps for weight, (_, row) in zip(weights, selected)) / total_weight
        if total_weight > 0
        else None
    )
    positives = sum(1 for _, row in selected if row.signed_outcome_bps > 0)
    negatives = sum(1 for _, row in selected if row.signed_outcome_bps < 0)
    n = len(selected)
    confidence = "HIGH" if n >= 75 and (average_similarity or 0.0) >= 0.78 else "MODERATE"
    analogues = tuple(
        HistoricalAnalogue(
            state_id=row.state_id,
            rank=rank,
            similarity=round(score, 4),
            period=row.period,
            signed_outcome_bps=round(row.signed_outcome_bps, 4),
            mfe_bps=round(row.mfe_bps, 4),
            mae_bps=round(row.mae_bps, 4),
            observed_at=row.observed_at,
            outcome_horizon=row.outcome_horizon,
            calculation_version=row.calculation_version,
            lineage_reference=row.lineage_reference,
        )
        for rank, (score, row) in enumerate(selected[:analogue_limit], start=1)
    )
    return SimilarityResult(
        True,
        n,
        round(100.0 * positives / n, 1),
        round(100.0 * negatives / n, 1),
        round(median(row.signed_outcome_bps for _, row in selected), 4),
        round(median(row.mfe_bps for _, row in selected), 4),
        round(median(row.mae_bps for _, row in selected), 4),
        None if expected is None else round(expected, 4),
        confidence,
        None if average_similarity is None else round(average_similarity, 4),
        periods,
        analogues=analogues,
        suppression_reason=None,
        unique_periods=len(periods),
    )
