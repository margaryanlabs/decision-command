"""Strict as-of dataset assembly for VETO market-belief research (SHADOW).

Historical ClickHouse feature/regime tables do not currently preserve
per-feature publication timestamps. This assembler deliberately refuses to
manufacture those timestamps. Only newly collected, explicitly provenanced
feature/label vintages can become training data. No DB access or production
decision authority is provided by this module.
"""
from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from math import isfinite
from typing import Sequence

from .market_belief import FeatureAxis, LabelledState

RESEARCH_STATUS = "SHADOW"
PRODUCTION_DECISION_AUTHORITY = False


@dataclass(frozen=True)
class ResearchFeatureVintage:
    instrument_id: str
    horizon: str
    episode_id: str
    name: str
    domain: str
    value: float | None
    observed_at: datetime
    available_at: datetime
    lineage_reference: str
    calculation_version: str
    quality_index: float


@dataclass(frozen=True)
class ResearchRegimeVintage:
    instrument_id: str
    horizon: str
    episode_id: str
    primary_regime: str
    observed_at: datetime
    available_at: datetime
    model_version: str
    feature_snapshot_reference: str


@dataclass(frozen=True)
class BeliefDatasetReadiness:
    instrument_id: str
    horizon: str
    cutoff: datetime
    label_candidates: int
    eligible_labels: int
    rows_with_any_eligible_feature: int
    missing_feature_values: int
    stale_feature_values: int
    future_available_feature_values: int
    quality_suppressed_feature_values: int
    required_feature_values: int
    observed_feature_values: int
    coverage_index: float
    status: str
    production_decision_authority: bool = False


@dataclass(frozen=True)
class AsOfTrainingDataset:
    rows: tuple[LabelledState, ...]
    readiness: BeliefDatasetReadiness
    research_status: str = RESEARCH_STATUS
    production_decision_authority: bool = False


def assemble_asof_training_dataset(
    *,
    instrument_id: str,
    horizon: str,
    training_cutoff: datetime,
    axes: Sequence[FeatureAxis],
    features: Sequence[ResearchFeatureVintage],
    regimes: Sequence[ResearchRegimeVintage],
    label_model_version: str,
    maximum_feature_age_seconds: float,
    minimum_feature_quality: float = 0.70,
) -> AsOfTrainingDataset:
    """Join historical features by actual availability, never revised latest.

    Labels are strict point-in-time observations; feature vintages must have
    been available no later than the label's observation time. A missing,
    unprovenanced, stale or low-quality feature remains None, never 0.0.
    Features are keyed by episode to prevent cross-session interpolation.
    """
    _aware(training_cutoff, "training_cutoff")
    if not instrument_id.strip() or not horizon.strip() or not label_model_version.strip():
        raise ValueError("instrument, horizon and frozen regime model version required")
    if not isfinite(maximum_feature_age_seconds) or maximum_feature_age_seconds <= 0:
        raise ValueError("positive feature age ceiling required")
    if not isfinite(minimum_feature_quality) or not 0 <= minimum_feature_quality <= 1:
        raise ValueError("feature quality floor must be in [0,1]")
    required = tuple(axes)
    if not required or len({item.name for item in required}) != len(required):
        raise ValueError("unique research feature axes required")
    if any(not item.name.strip() or not item.domain.strip() for item in required):
        raise ValueError("feature name and domain required")
    axis_domains = {item.name: item.domain for item in required}

    # Explicit duplicate/revision records are allowed only as separate
    # vintages. Exact duplicate observation/publication keys are ambiguous.
    seen_features: set[tuple[str, str, str, datetime, datetime]] = set()
    eligible_features: dict[tuple[str, str], list[ResearchFeatureVintage]] = {}
    for item in features:
        if item.instrument_id != instrument_id or item.horizon != horizon:
            continue
        if item.name not in axis_domains:
            continue
        if item.domain != axis_domains[item.name]:
            raise ValueError("domain attribution changed inside frozen training specification")
        if not item.episode_id.strip() or not item.lineage_reference.strip() or not item.calculation_version.strip():
            raise ValueError("feature vintage requires episode, lineage and calculation version")
        _aware(item.observed_at, "feature observed_at")
        _aware(item.available_at, "feature available_at")
        if item.available_at < item.observed_at:
            raise ValueError("feature cannot become available before it was observed")
        if not isfinite(item.quality_index) or not 0 <= item.quality_index <= 1:
            raise ValueError("feature quality must be a finite index")
        if item.value is not None and not isfinite(item.value):
            raise ValueError("feature value must be finite or explicitly missing")
        key = (item.episode_id, item.name, item.lineage_reference, item.observed_at, item.available_at)
        if key in seen_features:
            raise ValueError("duplicate feature provenance vintage")
        seen_features.add(key)
        eligible_features.setdefault((item.episode_id, item.name), []).append(item)

    seen_labels: set[tuple[str, datetime]] = set()
    selected: list[ResearchRegimeVintage] = []
    candidate_count = 0
    for label in regimes:
        if label.instrument_id != instrument_id or label.horizon != horizon:
            continue
        candidate_count += 1
        _aware(label.observed_at, "regime observed_at")
        _aware(label.available_at, "regime available_at")
        if not label.episode_id.strip() or not label.primary_regime.strip() or not label.feature_snapshot_reference.strip():
            raise ValueError("regime vintage requires episode, label and source feature reference")
        if label.model_version != label_model_version:
            raise ValueError("regime model version drift must start a new research dataset")
        if label.available_at < label.observed_at:
            raise ValueError("regime label cannot be available before observed time")
        if label.observed_at > training_cutoff or label.available_at > training_cutoff:
            continue
        key = (label.episode_id, label.observed_at)
        if key in seen_labels:
            raise ValueError("duplicate regime labels for one episode timestamp")
        seen_labels.add(key)
        selected.append(label)

    observed_count = 0
    missing_count = 0
    stale_count = 0
    future_count = 0
    quality_count = 0
    rows_any = 0
    joined: list[LabelledState] = []
    for label in sorted(selected, key=lambda item: (item.observed_at, item.episode_id)):
        by_name: dict[str, float | None] = {}
        available: dict[str, datetime] = {}
        original_observed: dict[str, datetime] = {}
        lineage: dict[str, str] = {}
        for axis in required:
            candidates = eligible_features.get((label.episode_id, axis.name), ())
            # Never select evidence observed or published after the decision.
            historically_seen = [
                item for item in candidates if item.observed_at <= label.observed_at
            ]
            timely = [
                item for item in historically_seen if item.available_at <= label.observed_at
            ]
            fresh = [
                item for item in timely
                if (label.observed_at - item.observed_at).total_seconds() <= maximum_feature_age_seconds
            ]
            if not historically_seen:
                missing_count += 1
            elif not timely:
                future_count += 1
            elif not fresh:
                stale_count += 1

            # Choose newest AS-OF vintage *before* checking its quality.
            # A low-quality correction or explicit withdrawal of a feature
            # must invalidate an older apparently valid value rather than
            # silently resurrect stale, superseded information.
            chosen = max(fresh, key=lambda x: (x.available_at, x.observed_at)) if fresh else None
            if chosen is not None:
                tied = [
                    row for row in fresh
                    if (row.available_at, row.observed_at) ==
                       (chosen.available_at, chosen.observed_at)
                ]
                if len(tied) != 1:
                    raise ValueError("ambiguous same-time feature revision vintage")
            if chosen is not None and (
                chosen.value is None or chosen.quality_index < minimum_feature_quality
            ):
                quality_count += 1
            if chosen is not None and chosen.value is not None and chosen.quality_index >= minimum_feature_quality:
                by_name[axis.name] = float(chosen.value)
                available[axis.name] = chosen.available_at
                original_observed[axis.name] = chosen.observed_at
                lineage[axis.name] = chosen.lineage_reference
                observed_count += 1
            else:
                by_name[axis.name] = None
        if available:
            rows_any += 1
        joined.append(LabelledState(
            episode_id=f"{instrument_id}:{label.episode_id}",
            regime=label.primary_regime,
            horizon=horizon,
            observed_at=label.observed_at,
            available_at=label.available_at,
            features=by_name,
            feature_available_at=available,
            feature_lineage=lineage,
            feature_observed_at=original_observed,
        ))
    total = len(selected) * len(required)
    status = (
        "NO_POINT_IN_TIME_LABELS" if not selected
        else "NO_VERIFIED_FEATURE_LINEAGE" if observed_count == 0
        else "PARTIAL_POINT_IN_TIME_EVIDENCE" if observed_count < total
        else "PIT_EVIDENCE_PRESENT_UNVALIDATED_LABELS"
    )
    report = BeliefDatasetReadiness(
        instrument_id=instrument_id, horizon=horizon, cutoff=training_cutoff,
        label_candidates=candidate_count, eligible_labels=len(selected),
        rows_with_any_eligible_feature=rows_any, missing_feature_values=missing_count,
        stale_feature_values=stale_count, future_available_feature_values=future_count,
        quality_suppressed_feature_values=quality_count,
        required_feature_values=total, observed_feature_values=observed_count,
        coverage_index=0.0 if total == 0 else observed_count / total,
        status=status,
    )
    return AsOfTrainingDataset(rows=tuple(joined), readiness=report)


def _aware(value: datetime, label: str) -> None:
    if value.tzinfo is None or value.utcoffset() is None:
        raise ValueError(f"{label} must be timezone-aware")
