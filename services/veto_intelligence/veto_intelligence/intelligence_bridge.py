from __future__ import annotations

from dataclasses import dataclass

from .intelligence_officer import DecisionImpact, IntelligenceAssessment


@dataclass(frozen=True, slots=True)
class IntelligenceDecisionConstraint:
    hard_veto: bool
    force_wait: bool
    confidence_multiplier: float
    reasons: tuple[str, ...]
    warning_state: str
    assessment_confidence: float
    evidence_coverage: float


def decision_constraint_from_assessment(
    assessment: IntelligenceAssessment | None,
) -> IntelligenceDecisionConstraint:
    """Convert FIO output into a bounded, fail-closed constraint for VETO.

    FIO may reduce permission but never create an ENTER decision. Directional
    authority remains with the deterministic market/portfolio admission stack.
    """
    if assessment is None:
        return IntelligenceDecisionConstraint(
            hard_veto=False,
            force_wait=True,
            confidence_multiplier=0.0,
            reasons=("FINANCIAL_INTELLIGENCE_UNAVAILABLE",),
            warning_state="UNKNOWN",
            assessment_confidence=0.0,
            evidence_coverage=0.0,
        )

    reasons: list[str] = []
    hard_veto = assessment.decision_impact is DecisionImpact.VETO
    force_wait = assessment.fail_closed or assessment.decision_impact is DecisionImpact.WAIT

    if assessment.fail_closed:
        reasons.append("FINANCIAL_INTELLIGENCE_INCOMPLETE")
    if hard_veto:
        reasons.append(f"FINANCIAL_INTELLIGENCE_{assessment.warning_state.value}")
    elif assessment.decision_impact is DecisionImpact.LOWER_CONFIDENCE:
        reasons.append("FINANCIAL_INTELLIGENCE_BUILDING_PRESSURE")
    elif assessment.decision_impact in {DecisionImpact.REDUCE, DecisionImpact.EXIT, DecisionImpact.RECONSIDER}:
        reasons.append(f"FINANCIAL_INTELLIGENCE_{assessment.decision_impact.value}")

    # Confidence can only be preserved or reduced by FIO. This prevents a
    # narrative/LLM layer from manufacturing conviction above deterministic
    # market evidence.
    confidence_multiplier = min(
        1.0,
        max(0.0, assessment.confidence),
        max(0.0, assessment.overall_coverage),
    )
    if assessment.decision_impact is DecisionImpact.LOWER_CONFIDENCE:
        confidence_multiplier *= 0.75
    if force_wait or hard_veto:
        confidence_multiplier = min(confidence_multiplier, 0.50)

    return IntelligenceDecisionConstraint(
        hard_veto=hard_veto,
        force_wait=force_wait,
        confidence_multiplier=round(confidence_multiplier, 4),
        reasons=tuple(dict.fromkeys(reasons)),
        warning_state=assessment.warning_state.value,
        assessment_confidence=assessment.confidence,
        evidence_coverage=assessment.overall_coverage,
    )
