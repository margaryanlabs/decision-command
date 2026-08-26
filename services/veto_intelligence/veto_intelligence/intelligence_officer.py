from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime, timezone
from enum import StrEnum
from math import exp
from statistics import mean
from typing import Iterable


class MissionPriority(StrEnum):
    CAPITAL_PRESERVATION = "CAPITAL_PRESERVATION"
    ASYMMETRIC_OPPORTUNITY = "ASYMMETRIC_OPPORTUNITY"
    REGIME_CHANGE = "REGIME_CHANGE"
    THESIS_BREAK = "THESIS_BREAK"
    UNKNOWN_UNKNOWN = "UNKNOWN_UNKNOWN"


class HypothesisStatus(StrEnum):
    UNSCORED = "UNSCORED"
    SUPPORTED = "SUPPORTED"
    CONTESTED = "CONTESTED"
    WEAKENING = "WEAKENING"
    REJECTED = "REJECTED"
    UNRESOLVED = "UNRESOLVED"


class EarlyWarningState(StrEnum):
    NORMAL = "NORMAL"
    WATCH = "WATCH"
    ANOMALY = "ANOMALY"
    BUILDING_PRESSURE = "BUILDING_PRESSURE"
    PRE_CRISIS = "PRE_CRISIS"
    EVENT = "EVENT"
    AFTERMATH = "AFTERMATH"


class DecisionImpact(StrEnum):
    NONE = "NONE"
    LOWER_CONFIDENCE = "LOWER_CONFIDENCE"
    WAIT = "WAIT"
    REDUCE = "REDUCE"
    EXIT = "EXIT"
    VETO = "VETO"
    RECONSIDER = "RECONSIDER"


@dataclass(frozen=True, slots=True)
class IntelligenceMission:
    mission_id: str
    target: str
    objective: str
    horizon: str
    priority: MissionPriority
    created_at: datetime = field(default_factory=lambda: datetime.now(timezone.utc))
    capital_context: str | None = None
    user_thesis: str | None = None


@dataclass(frozen=True, slots=True)
class IntelligenceRequirement:
    requirement_id: str
    mission_id: str
    question: str
    evidence_families: tuple[str, ...]
    materiality: float = 1.0


@dataclass(frozen=True, slots=True)
class Hypothesis:
    hypothesis_id: str
    mission_id: str
    statement: str
    expected_if_true: tuple[str, ...]
    expected_if_false: tuple[str, ...] = ()
    prior: float = 0.5


@dataclass(frozen=True, slots=True)
class Evidence:
    evidence_id: str
    mission_id: str
    family: str
    claim: str
    source: str
    observed_at: datetime
    polarity: float
    confidence: float
    reliability: float
    half_life_seconds: float
    hypothesis_ids: tuple[str, ...] = ()
    contradicts_hypothesis_ids: tuple[str, ...] = ()
    provenance: str | None = None

    def __post_init__(self) -> None:
        if not -1.0 <= self.polarity <= 1.0:
            raise ValueError("polarity must be in [-1, 1]")
        if not 0.0 <= self.confidence <= 1.0:
            raise ValueError("confidence must be in [0, 1]")
        if not 0.0 <= self.reliability <= 1.0:
            raise ValueError("reliability must be in [0, 1]")
        if self.half_life_seconds <= 0:
            raise ValueError("half_life_seconds must be positive")


@dataclass(frozen=True, slots=True)
class HypothesisAssessment:
    hypothesis_id: str
    posterior_score: float
    status: HypothesisStatus
    supporting_evidence: tuple[str, ...]
    contradicting_evidence: tuple[str, ...]
    evidence_coverage: float


@dataclass(frozen=True, slots=True)
class IntelligenceLead:
    title: str
    rationale: str
    severity: float
    novelty: float
    evidence_ids: tuple[str, ...]
    decision_impact: DecisionImpact = DecisionImpact.NONE


@dataclass(frozen=True, slots=True)
class IntelligenceAssessment:
    mission_id: str
    generated_at: datetime
    hypothesis_assessments: tuple[HypothesisAssessment, ...]
    overall_coverage: float
    confidence: float
    warning_state: EarlyWarningState
    critical_findings: tuple[str, ...]
    key_unknowns: tuple[str, ...]
    leads: tuple[IntelligenceLead, ...]
    red_team_case: str | None
    decision_impact: DecisionImpact
    fail_closed: bool


def _freshness_weight(observed_at: datetime, half_life_seconds: float, now: datetime) -> float:
    age = max(0.0, (now - observed_at).total_seconds())
    return exp(-0.6931471805599453 * age / half_life_seconds)


def score_hypothesis(
    hypothesis: Hypothesis,
    evidence: Iterable[Evidence],
    *,
    now: datetime | None = None,
    minimum_effective_weight: float = 0.04,
) -> HypothesisAssessment:
    now = now or datetime.now(timezone.utc)
    support: list[str] = []
    contradict: list[str] = []
    weighted_signal = 0.0
    total_weight = 0.0
    represented_families: set[str] = set()

    for item in evidence:
        relevant = hypothesis.hypothesis_id in item.hypothesis_ids
        adverse = hypothesis.hypothesis_id in item.contradicts_hypothesis_ids
        if not relevant and not adverse:
            continue
        freshness = _freshness_weight(item.observed_at, item.half_life_seconds, now)
        weight = item.confidence * item.reliability * freshness
        if weight < minimum_effective_weight:
            continue
        represented_families.add(item.family)
        signed = abs(item.polarity) if relevant else -abs(item.polarity)
        weighted_signal += signed * weight
        total_weight += weight
        (support if relevant else contradict).append(item.evidence_id)

    if total_weight <= 0:
        return HypothesisAssessment(
            hypothesis_id=hypothesis.hypothesis_id,
            posterior_score=hypothesis.prior,
            status=HypothesisStatus.UNRESOLVED,
            supporting_evidence=(),
            contradicting_evidence=(),
            evidence_coverage=0.0,
        )

    normalized = max(-1.0, min(1.0, weighted_signal / total_weight))
    posterior = max(0.0, min(1.0, hypothesis.prior + normalized * 0.35))
    coverage = min(1.0, len(represented_families) / 4.0)

    if posterior >= 0.68 and contradict:
        status = HypothesisStatus.CONTESTED
    elif posterior >= 0.68:
        status = HypothesisStatus.SUPPORTED
    elif posterior <= 0.30:
        status = HypothesisStatus.REJECTED
    elif posterior < hypothesis.prior - 0.12:
        status = HypothesisStatus.WEAKENING
    else:
        status = HypothesisStatus.UNRESOLVED

    return HypothesisAssessment(
        hypothesis_id=hypothesis.hypothesis_id,
        posterior_score=round(posterior, 4),
        status=status,
        supporting_evidence=tuple(support),
        contradicting_evidence=tuple(contradict),
        evidence_coverage=round(coverage, 4),
    )


def detect_narrative_divergence(
    *,
    stated_signal: float,
    revealed_signal: float,
    minimum_gap: float = 0.65,
) -> float:
    """Return a bounded divergence score without inferring intent or deception."""
    gap = abs(max(-1.0, min(1.0, stated_signal)) - max(-1.0, min(1.0, revealed_signal)))
    return 0.0 if gap < minimum_gap else round(min(1.0, gap / 2.0), 4)


def classify_early_warning(
    *,
    anomaly_score: float,
    pressure_score: float,
    event_score: float,
    post_event: bool = False,
) -> EarlyWarningState:
    anomaly = max(0.0, min(1.0, anomaly_score))
    pressure = max(0.0, min(1.0, pressure_score))
    event = max(0.0, min(1.0, event_score))
    if post_event and event >= 0.55:
        return EarlyWarningState.AFTERMATH
    if event >= 0.86:
        return EarlyWarningState.EVENT
    if pressure >= 0.84 and anomaly >= 0.66:
        return EarlyWarningState.PRE_CRISIS
    if pressure >= 0.64 and anomaly >= 0.50:
        return EarlyWarningState.BUILDING_PRESSURE
    if anomaly >= 0.66:
        return EarlyWarningState.ANOMALY
    if anomaly >= 0.38 or pressure >= 0.38:
        return EarlyWarningState.WATCH
    return EarlyWarningState.NORMAL


def build_red_team_case(assessments: Iterable[HypothesisAssessment]) -> str | None:
    rows = list(assessments)
    if not rows:
        return None
    challenged = sorted(
        rows,
        key=lambda row: (len(row.contradicting_evidence), -row.posterior_score),
        reverse=True,
    )
    candidate = challenged[0]
    if not candidate.contradicting_evidence:
        return "No independent contradiction is strong enough yet; treat absence of contradiction as an unknown, not confirmation."
    return (
        f"Strongest challenge targets {candidate.hypothesis_id}: "
        f"{len(candidate.contradicting_evidence)} contradictory evidence item(s) remain material."
    )


def assess_mission(
    mission: IntelligenceMission,
    hypotheses: Iterable[Hypothesis],
    evidence: Iterable[Evidence],
    *,
    required_families: Iterable[str],
    anomaly_score: float = 0.0,
    pressure_score: float = 0.0,
    event_score: float = 0.0,
    now: datetime | None = None,
    minimum_coverage: float = 0.70,
) -> IntelligenceAssessment:
    now = now or datetime.now(timezone.utc)
    evidence_rows = list(evidence)
    hypothesis_rows = list(hypotheses)
    assessments = tuple(score_hypothesis(row, evidence_rows, now=now) for row in hypothesis_rows)

    required = {family for family in required_families if family}
    fresh_families = {
        row.family
        for row in evidence_rows
        if row.confidence * row.reliability * _freshness_weight(row.observed_at, row.half_life_seconds, now) >= 0.04
    }
    overall_coverage = 1.0 if not required else len(required & fresh_families) / len(required)
    mean_hypothesis_coverage = mean([row.evidence_coverage for row in assessments]) if assessments else 0.0
    confidence = min(overall_coverage, 0.55 * overall_coverage + 0.45 * mean_hypothesis_coverage)
    warning_state = classify_early_warning(
        anomaly_score=anomaly_score,
        pressure_score=pressure_score,
        event_score=event_score,
    )

    critical: list[str] = []
    unknowns: list[str] = []
    for row in assessments:
        if row.status in {HypothesisStatus.SUPPORTED, HypothesisStatus.CONTESTED}:
            critical.append(f"{row.hypothesis_id}: {row.status.value} ({row.posterior_score:.0%})")
        if row.status is HypothesisStatus.UNRESOLVED:
            unknowns.append(row.hypothesis_id)
    for family in sorted(required - fresh_families):
        unknowns.append(f"missing:{family}")

    fail_closed = overall_coverage < minimum_coverage
    if fail_closed:
        impact = DecisionImpact.WAIT
    elif warning_state in {EarlyWarningState.PRE_CRISIS, EarlyWarningState.EVENT}:
        impact = DecisionImpact.VETO
    elif warning_state is EarlyWarningState.BUILDING_PRESSURE:
        impact = DecisionImpact.LOWER_CONFIDENCE
    else:
        impact = DecisionImpact.NONE

    return IntelligenceAssessment(
        mission_id=mission.mission_id,
        generated_at=now,
        hypothesis_assessments=assessments,
        overall_coverage=round(overall_coverage, 4),
        confidence=round(confidence, 4),
        warning_state=warning_state,
        critical_findings=tuple(critical),
        key_unknowns=tuple(dict.fromkeys(unknowns)),
        leads=(),
        red_team_case=build_red_team_case(assessments),
        decision_impact=impact,
        fail_closed=fail_closed,
    )
