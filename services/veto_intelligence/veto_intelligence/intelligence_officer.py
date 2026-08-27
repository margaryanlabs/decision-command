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
        supporting_evidence=tuple(dict.fromkeys(support)),
        contradicting_evidence=tuple(dict.fromkeys(contradict)),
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


def _evidence_metadata(evidence: Iterable[Evidence]) -> dict[str, Evidence]:
    return {row.evidence_id: row for row in evidence}


def build_red_team_case(
    hypotheses: Iterable[Hypothesis],
    assessments: Iterable[HypothesisAssessment],
    evidence: Iterable[Evidence],
    *,
    user_thesis: str | None = None,
) -> str | None:
    hypothesis_rows = list(hypotheses)
    assessment_rows = list(assessments)
    if not assessment_rows:
        return None
    hypothesis_map = {row.hypothesis_id: row for row in hypothesis_rows}
    evidence_map = _evidence_metadata(evidence)
    dominant = max(assessment_rows, key=lambda row: row.posterior_score)
    alternatives = [row for row in assessment_rows if row.hypothesis_id != dominant.hypothesis_id]
    alternative = max(
        alternatives,
        key=lambda row: (row.posterior_score + 0.04 * len(row.supporting_evidence), len(row.contradicting_evidence)),
        default=None,
    )
    contradiction_rows = [evidence_map[eid] for eid in dominant.contradicting_evidence if eid in evidence_map]
    contradiction_families = sorted({row.family for row in contradiction_rows})
    contradiction_sources = sorted({row.source for row in contradiction_rows})
    dominant_statement = hypothesis_map.get(dominant.hypothesis_id)
    alternative_statement = hypothesis_map.get(alternative.hypothesis_id) if alternative else None
    thesis_prefix = f"User thesis under challenge: {user_thesis.strip()[:180]}. " if user_thesis and user_thesis.strip() else ""
    if alternative is None and not contradiction_rows:
        return thesis_prefix + "No independent alternative or contradiction is strong enough yet; absence of contradiction remains an unknown, not confirmation."
    pieces = [
        thesis_prefix + f"Dominant explanation is {dominant_statement.statement if dominant_statement else dominant.hypothesis_id} ({dominant.posterior_score:.0%})."
    ]
    if alternative is not None:
        pieces.append(
            f"Red-team alternative is {alternative_statement.statement if alternative_statement else alternative.hypothesis_id} ({alternative.posterior_score:.0%})."
        )
    if contradiction_rows:
        pieces.append(
            f"The dominant case still faces {len(contradiction_rows)} material contradiction(s) across {len(contradiction_families)} evidence family/families and {len(contradiction_sources)} source(s)."
        )
    else:
        pieces.append("No material direct contradiction is currently observed; treat this as weak red-team coverage rather than validation.")
    return " ".join(pieces)


def build_intelligence_leads(
    hypotheses: Iterable[Hypothesis],
    assessments: Iterable[HypothesisAssessment],
    evidence: Iterable[Evidence],
    *,
    warning_state: EarlyWarningState,
) -> tuple[IntelligenceLead, ...]:
    hypothesis_map = {row.hypothesis_id: row for row in hypotheses}
    evidence_map = _evidence_metadata(evidence)
    rows = list(assessments)
    leads: list[IntelligenceLead] = []

    for assessment in rows:
        if assessment.status not in {HypothesisStatus.CONTESTED, HypothesisStatus.WEAKENING} or not assessment.contradicting_evidence:
            continue
        contradictions = [evidence_map[eid] for eid in assessment.contradicting_evidence if eid in evidence_map]
        families = {row.family for row in contradictions}
        sources = {row.source for row in contradictions}
        if not contradictions:
            continue
        statement = hypothesis_map.get(assessment.hypothesis_id)
        severity = min(1.0, 0.45 + 0.08 * len(contradictions) + 0.06 * len(families))
        novelty = min(1.0, 0.25 + 0.10 * len(families) + 0.08 * len(sources))
        impact = DecisionImpact.RECONSIDER if len(families) >= 2 or assessment.status is HypothesisStatus.CONTESTED else DecisionImpact.LOWER_CONFIDENCE
        leads.append(IntelligenceLead(
            title=f"Contradiction cluster · {assessment.hypothesis_id}",
            rationale=(
                f"{statement.statement if statement else assessment.hypothesis_id} has {len(contradictions)} live contradiction(s) "
                f"across {len(families)} evidence family/families and {len(sources)} source(s)."
            ),
            severity=round(severity, 4),
            novelty=round(novelty, 4),
            evidence_ids=tuple(row.evidence_id for row in contradictions),
            decision_impact=impact,
        ))

    ranked = sorted(rows, key=lambda row: row.posterior_score, reverse=True)
    if len(ranked) >= 2:
        first, second = ranked[:2]
        spread = first.posterior_score - second.posterior_score
        if first.posterior_score >= 0.45 and second.posterior_score >= 0.45 and spread <= 0.12:
            evidence_ids = tuple(dict.fromkeys((*first.supporting_evidence, *second.supporting_evidence)))
            leads.append(IntelligenceLead(
                title="Competing explanations remain unresolved",
                rationale=(
                    f"Top hypotheses are separated by only {spread:.0%}: {first.hypothesis_id} {first.posterior_score:.0%} vs "
                    f"{second.hypothesis_id} {second.posterior_score:.0%}. Decision confidence should not collapse this disagreement into one story."
                ),
                severity=0.58,
                novelty=0.52,
                evidence_ids=evidence_ids,
                decision_impact=DecisionImpact.WAIT,
            ))

    if warning_state in {EarlyWarningState.BUILDING_PRESSURE, EarlyWarningState.PRE_CRISIS, EarlyWarningState.EVENT}:
        severity_map = {
            EarlyWarningState.BUILDING_PRESSURE: 0.68,
            EarlyWarningState.PRE_CRISIS: 0.88,
            EarlyWarningState.EVENT: 0.96,
        }
        impact_map = {
            EarlyWarningState.BUILDING_PRESSURE: DecisionImpact.LOWER_CONFIDENCE,
            EarlyWarningState.PRE_CRISIS: DecisionImpact.VETO,
            EarlyWarningState.EVENT: DecisionImpact.VETO,
        }
        active_evidence = sorted(
            evidence_map.values(),
            key=lambda row: (row.confidence * row.reliability, row.observed_at),
            reverse=True,
        )[:8]
        leads.append(IntelligenceLead(
            title=f"Early warning · {warning_state.value.replace('_', ' ')}",
            rationale="Observed market state has moved beyond normal monitoring and requires explicit decision review before capital is increased.",
            severity=severity_map[warning_state],
            novelty=0.45,
            evidence_ids=tuple(row.evidence_id for row in active_evidence),
            decision_impact=impact_map[warning_state],
        ))

    # Stable deterministic ordering: most severe/novel leads first, then title.
    return tuple(sorted(leads, key=lambda row: (-row.severity, -row.novelty, row.title)))


def _strongest_impact(base: DecisionImpact, leads: Iterable[IntelligenceLead]) -> DecisionImpact:
    rank = {
        DecisionImpact.NONE: 0,
        DecisionImpact.LOWER_CONFIDENCE: 1,
        DecisionImpact.RECONSIDER: 2,
        DecisionImpact.WAIT: 3,
        DecisionImpact.REDUCE: 4,
        DecisionImpact.EXIT: 5,
        DecisionImpact.VETO: 6,
    }
    strongest = base
    for lead in leads:
        if rank[lead.decision_impact] > rank[strongest]:
            strongest = lead.decision_impact
    return strongest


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
    # Evidence IDs are immutable lineage keys. Keep only one copy if a current collection cycle also loaded it from memory.
    evidence_rows = list({row.evidence_id: row for row in evidence}.values())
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
        base_impact = DecisionImpact.WAIT
    elif warning_state in {EarlyWarningState.PRE_CRISIS, EarlyWarningState.EVENT}:
        base_impact = DecisionImpact.VETO
    elif warning_state is EarlyWarningState.BUILDING_PRESSURE:
        base_impact = DecisionImpact.LOWER_CONFIDENCE
    else:
        base_impact = DecisionImpact.NONE

    leads = build_intelligence_leads(
        hypothesis_rows,
        assessments,
        evidence_rows,
        warning_state=warning_state,
    )
    impact = _strongest_impact(base_impact, leads)

    return IntelligenceAssessment(
        mission_id=mission.mission_id,
        generated_at=now,
        hypothesis_assessments=assessments,
        overall_coverage=round(overall_coverage, 4),
        confidence=round(confidence, 4),
        warning_state=warning_state,
        critical_findings=tuple(critical),
        key_unknowns=tuple(dict.fromkeys(unknowns)),
        leads=leads,
        red_team_case=build_red_team_case(hypothesis_rows, assessments, evidence_rows, user_thesis=mission.user_thesis),
        decision_impact=impact,
        fail_closed=fail_closed,
    )
