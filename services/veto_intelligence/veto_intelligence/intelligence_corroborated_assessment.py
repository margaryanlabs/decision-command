from __future__ import annotations

from datetime import datetime, timezone
from statistics import mean
from typing import Iterable

from .intelligence_corroboration import (
    SourceIndependenceReport,
    collapse_lineage_signal,
    effective_weight,
    lineage_key,
    source_independence_report,
)
from .intelligence_officer import (
    DecisionImpact,
    EarlyWarningState,
    Evidence,
    Hypothesis,
    HypothesisAssessment,
    HypothesisStatus,
    IntelligenceAssessment,
    IntelligenceLead,
    IntelligenceMission,
    build_intelligence_leads,
    build_red_team_case,
    classify_early_warning,
)


def score_hypothesis_corroborated(
    hypothesis: Hypothesis,
    evidence: Iterable[Evidence],
    *,
    now: datetime | None = None,
    minimum_effective_weight: float = 0.04,
) -> HypothesisAssessment:
    """Score one hypothesis without allowing duplicated lineage to outvote peers."""
    now = now or datetime.now(timezone.utc)
    support: list[str] = []
    contradict: list[str] = []
    represented_families: set[str] = set()
    signal_rows: list[tuple[Evidence, float, float]] = []

    for item in evidence:
        relevant = hypothesis.hypothesis_id in item.hypothesis_ids
        adverse = hypothesis.hypothesis_id in item.contradicts_hypothesis_ids
        if not relevant and not adverse:
            continue
        weight = effective_weight(item, now)
        if weight < minimum_effective_weight:
            continue
        represented_families.add(item.family)
        signed = abs(item.polarity) if relevant else -abs(item.polarity)
        signal_rows.append((item, signed, weight))
        (support if relevant else contradict).append(item.evidence_id)

    weighted_signal, total_weight = collapse_lineage_signal(signal_rows)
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


def _source_dependency_lead(
    report: SourceIndependenceReport,
    evidence: Iterable[Evidence],
) -> IntelligenceLead | None:
    if report.nominal_channels < 2 or report.status not in {"CORRELATED", "SINGLE_LINEAGE"}:
        return None
    evidence_rows = list(evidence)
    dominant_lineage = report.lineage_counts[0][0] if report.lineage_counts else None
    ids = tuple(
        row.evidence_id for row in evidence_rows if dominant_lineage and lineage_key(row) == dominant_lineage
    )[:12]
    severity = min(0.92, 0.52 + (1.0 - report.independence_score) * 0.40)
    return IntelligenceLead(
        title="Source-lineage concentration",
        rationale=(
            f"{report.nominal_channels} nominal source/family channel(s) collapse to "
            f"{report.independent_lineages} upstream lineage(s); independence score "
            f"{report.independence_score:.0%}. Repeated or syndicated reporting must not be treated as independent corroboration."
        ),
        severity=round(severity, 4),
        novelty=0.48,
        evidence_ids=ids,
        decision_impact=DecisionImpact.LOWER_CONFIDENCE,
    )


def assess_mission_corroborated(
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
) -> tuple[IntelligenceAssessment, SourceIndependenceReport]:
    now = now or datetime.now(timezone.utc)
    evidence_rows = list({row.evidence_id: row for row in evidence}.values())
    hypothesis_rows = list(hypotheses)
    assessments = tuple(
        score_hypothesis_corroborated(row, evidence_rows, now=now) for row in hypothesis_rows
    )

    required = {family for family in required_families if family}
    fresh_families = {
        row.family for row in evidence_rows if effective_weight(row, now) >= 0.04
    }
    overall_coverage = 1.0 if not required else len(required & fresh_families) / len(required)
    mean_hypothesis_coverage = mean([row.evidence_coverage for row in assessments]) if assessments else 0.0
    base_confidence = min(overall_coverage, 0.55 * overall_coverage + 0.45 * mean_hypothesis_coverage)
    independence = source_independence_report(evidence_rows, now=now)

    # Only penalize when the system appears to have multiple channels but those
    # channels collapse onto fewer upstream lineages. A single honest source is
    # not made worse merely because no corroborator exists; it remains visible
    # as SINGLE_LINEAGE instead of being called independent confirmation.
    independence_multiplier = 1.0
    if independence.nominal_channels >= 2 and independence.independence_score < 1.0:
        independence_multiplier = 0.72 + 0.28 * independence.independence_score
    confidence = base_confidence * independence_multiplier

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

    if independence.status == "CORRELATED":
        unknowns.append("source_independence:correlated")
    elif independence.status == "SINGLE_LINEAGE" and (
        independence.nominal_channels >= 2 or len(fresh_families) >= 2
    ):
        unknowns.append("source_independence:single_lineage")

    source_fail_closed = (
        independence.status in {"CORRELATED", "SINGLE_LINEAGE"}
        and independence.nominal_channels >= 3
        and independence.independence_score < 0.40
    )
    fail_closed = overall_coverage < minimum_coverage or source_fail_closed
    if fail_closed:
        base_impact = DecisionImpact.WAIT
    elif warning_state in {EarlyWarningState.PRE_CRISIS, EarlyWarningState.EVENT}:
        base_impact = DecisionImpact.VETO
    elif warning_state is EarlyWarningState.BUILDING_PRESSURE:
        base_impact = DecisionImpact.LOWER_CONFIDENCE
    else:
        base_impact = DecisionImpact.NONE

    leads = list(build_intelligence_leads(
        hypothesis_rows,
        assessments,
        evidence_rows,
        warning_state=warning_state,
    ))
    dependency_lead = _source_dependency_lead(independence, evidence_rows)
    if dependency_lead is not None:
        leads.append(dependency_lead)
    leads = sorted(leads, key=lambda row: (-row.severity, -row.novelty, row.title))
    impact = _strongest_impact(base_impact, leads)

    red_team = build_red_team_case(
        hypothesis_rows,
        assessments,
        evidence_rows,
        user_thesis=mission.user_thesis,
    )
    lineage_note = (
        f"Source independence: {independence.status}; {independence.independent_lineages} lineage(s) "
        f"from {independence.nominal_channels} nominal channel(s), score {independence.independence_score:.0%}."
    )
    red_team = f"{red_team} {lineage_note}" if red_team else lineage_note

    return IntelligenceAssessment(
        mission_id=mission.mission_id,
        generated_at=now,
        hypothesis_assessments=assessments,
        overall_coverage=round(overall_coverage, 4),
        confidence=round(confidence, 4),
        warning_state=warning_state,
        critical_findings=tuple(critical),
        key_unknowns=tuple(dict.fromkeys(unknowns)),
        leads=tuple(leads),
        red_team_case=red_team,
        decision_impact=impact,
        fail_closed=fail_closed,
    ), independence
