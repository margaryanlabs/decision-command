from __future__ import annotations

from dataclasses import dataclass
from math import sqrt
from statistics import median
from typing import Iterable, Mapping


SIMILARITY_VERSION = "regime-similarity-v1"


@dataclass(slots=True, frozen=True)
class HistoricalState:
    state_id: str
    features: Mapping[str, float]
    regime_probabilities: Mapping[str, float]
    signed_outcome_bps: float
    mfe_bps: float
    mae_bps: float
    period: str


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


def _cosine(left: Mapping[str, float], right: Mapping[str, float], keys: tuple[str, ...]) -> float:
    dot = sum(float(left.get(key, 0.0)) * float(right.get(key, 0.0)) for key in keys)
    left_norm = sqrt(sum(float(left.get(key, 0.0)) ** 2 for key in keys))
    right_norm = sqrt(sum(float(right.get(key, 0.0)) ** 2 for key in keys))
    if left_norm <= 0 or right_norm <= 0:
        return 0.0
    return max(-1.0, min(1.0, dot / (left_norm * right_norm)))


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
) -> SimilarityResult:
    scored: list[tuple[float, HistoricalState]] = []
    for row in history:
        feature_similarity = _cosine(current_features, row.features, feature_keys)
        regime_similarity = _cosine(current_regimes, row.regime_probabilities, regime_keys)
        score = 0.70 * feature_similarity + 0.30 * regime_similarity
        if score >= minimum_similarity:
            scored.append((score, row))
    selected = sorted(scored, key=lambda item: item[0], reverse=True)[:top_k]
    if len(selected) < minimum_sample:
        return SimilarityResult(
            False,
            len(selected),
            None,
            None,
            None,
            None,
            None,
            None,
            "INSUFFICIENT_SAMPLE",
            None if not selected else sum(score for score, _ in selected) / len(selected),
            tuple(sorted({row.period for _, row in selected})),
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
    confidence = "HIGH" if n >= 75 and sum(weights) / n >= 0.78 else "MODERATE"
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
        round(sum(weights) / n, 4),
        tuple(sorted({row.period for _, row in selected})),
    )
