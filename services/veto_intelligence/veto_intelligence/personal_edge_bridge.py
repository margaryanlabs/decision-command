from __future__ import annotations

from dataclasses import replace

from .decision_object import DecisionState, StructuredDecision
from .personal_edge import PersonalRiskAssessment


PERSONAL_EDGE_BRIDGE_VERSION = "personal-edge-bridge-v1"


def apply_personal_edge(decision: StructuredDecision, assessment: PersonalRiskAssessment) -> StructuredDecision:
    """Personal Edge is asymmetric: it may only make admission more conservative.

    It can never create ENTER, increase confidence, or override market/data hard vetoes.
    Sparse history has no effect.
    """
    if assessment.state in {"INSUFFICIENT_HISTORY", "CLEAR"}:
        return decision

    if decision.decision in {DecisionState.VETO, DecisionState.UNAVAILABLE, DecisionState.EXIT}:
        return decision

    risks=list(decision.risks)
    risks.extend(f"PERSONAL_EDGE:{reason}" for reason in assessment.reasons)
    evidence=list(decision.evidence)
    evidence.append({
        "type":"personal_edge",
        "state":assessment.state,
        "risk_score":assessment.risk_score,
        "confidence":assessment.confidence,
        "matched_segments":list(assessment.matched_segments),
        "calculation_version":assessment.calculation_version,
    })

    if assessment.state == "VETO" and decision.decision in {DecisionState.ENTER, DecisionState.WAIT}:
        state=DecisionState.VETO
    elif assessment.state == "WAIT" and decision.decision == DecisionState.ENTER:
        state=DecisionState.WAIT
    else:
        state=decision.decision

    return replace(decision,decision=state,risks=risks,evidence=evidence)
