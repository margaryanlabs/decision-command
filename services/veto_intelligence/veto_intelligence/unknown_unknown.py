from __future__ import annotations

from dataclasses import dataclass
from math import isfinite
from typing import Mapping


UNKNOWN_UNKNOWN_VERSION = "unknown-unknown-v1"


@dataclass(frozen=True, slots=True)
class FeatureBaseline:
    feature: str
    mean: float
    std: float
    reliability: float = 1.0
    family: str = "unknown"

    def __post_init__(self) -> None:
        if self.std < 0:
            raise ValueError("std cannot be negative")
        if not 0.0 <= self.reliability <= 1.0:
            raise ValueError("reliability must be in [0, 1]")


@dataclass(frozen=True, slots=True)
class RelationshipBaseline:
    left: str
    right: str
    expected_correlation: float
    current_correlation: float
    reliability: float = 1.0

    def __post_init__(self) -> None:
        if not -1.0 <= self.expected_correlation <= 1.0:
            raise ValueError("expected_correlation must be in [-1, 1]")
        if not -1.0 <= self.current_correlation <= 1.0:
            raise ValueError("current_correlation must be in [-1, 1]")
        if not 0.0 <= self.reliability <= 1.0:
            raise ValueError("reliability must be in [0, 1]")


@dataclass(frozen=True, slots=True)
class UnknownUnknownLead:
    score: float
    novelty: float
    severity: float
    affected_features: tuple[str, ...]
    affected_families: tuple[str, ...]
    reasons: tuple[str, ...]
    relationship_breaks: tuple[str, ...]
    publishable: bool
    methodology_version: str = UNKNOWN_UNKNOWN_VERSION


def _z_score(value: float, baseline: FeatureBaseline) -> float:
    if baseline.std <= 1e-12:
        return 0.0
    return (value - baseline.mean) / baseline.std


def hunt_unknown_unknowns(
    current_features: Mapping[str, float],
    baselines: Mapping[str, FeatureBaseline],
    relationships: tuple[RelationshipBaseline, ...] = (),
    *,
    minimum_feature_z: float = 2.5,
    minimum_independent_families: int = 2,
    minimum_relationship_break: float = 0.70,
    minimum_publish_score: float = 0.58,
) -> UnknownUnknownLead:
    """Detect unusual configurations without inventing a directional trade signal.

    The hunter promotes a lead only when the anomaly is corroborated across
    independent evidence families or when a historically stable relationship
    breaks materially. A single noisy feature remains research-only.
    """

    anomalous: list[tuple[str, float, str, float]] = []
    for name, value in current_features.items():
        baseline = baselines.get(name)
        if baseline is None or not isfinite(value):
            continue
        z = _z_score(float(value), baseline)
        weighted = abs(z) * baseline.reliability
        if abs(z) >= minimum_feature_z and baseline.reliability >= 0.40:
            anomalous.append((name, z, baseline.family, weighted))

    relationship_breaks: list[tuple[str, float]] = []
    for row in relationships:
        gap = abs(row.expected_correlation - row.current_correlation)
        weighted_gap = min(1.0, gap / 2.0) * row.reliability
        if gap >= minimum_relationship_break and row.reliability >= 0.50:
            relationship_breaks.append((f"{row.left}<->{row.right}", weighted_gap))

    families = {family for _, _, family, _ in anomalous if family}
    feature_strength = 0.0
    if anomalous:
        feature_strength = min(
            1.0,
            sum(min(1.0, weighted / 5.0) for _, _, _, weighted in anomalous) / max(1, len(anomalous)),
        )
    relationship_strength = max((score for _, score in relationship_breaks), default=0.0)

    independence_multiplier = min(1.0, len(families) / max(1, minimum_independent_families))
    # Independent multi-family anomalies are the primary signal. Relationship
    # breaks corroborate them or can stand alone when the historical relation
    # changes dramatically. This weighting still keeps a single-feature spike
    # below the default publish threshold.
    score = min(1.0, 0.80 * feature_strength * independence_multiplier + 0.20 * relationship_strength)
    novelty = min(1.0, 0.60 * feature_strength + 0.40 * relationship_strength)
    severity = min(1.0, 0.70 * score + 0.30 * max(feature_strength, relationship_strength))

    reasons: list[str] = []
    for name, z, family, _ in sorted(anomalous, key=lambda row: abs(row[1]), reverse=True):
        reasons.append(f"{name} deviated {z:.2f}σ from baseline ({family})")
    for name, break_score in sorted(relationship_breaks, key=lambda row: row[1], reverse=True):
        reasons.append(f"relationship break {name} scored {break_score:.2f}")

    corroborated = len(families) >= minimum_independent_families
    strong_relationship_break = relationship_strength >= 0.55
    publishable = score >= minimum_publish_score and (corroborated or strong_relationship_break)

    return UnknownUnknownLead(
        score=round(score, 4),
        novelty=round(novelty, 4),
        severity=round(severity, 4),
        affected_features=tuple(sorted(name for name, _, _, _ in anomalous)),
        affected_families=tuple(sorted(families)),
        reasons=tuple(reasons),
        relationship_breaks=tuple(name for name, _ in relationship_breaks),
        publishable=publishable,
    )
