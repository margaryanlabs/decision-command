from __future__ import annotations

from dataclasses import dataclass
from enum import Enum

from app.services.cross_asset_canary_event_study import EventStudyAssessment, EventStudyState


class CausalAdvanceDecision(str, Enum):
    ADVANCE_OK = "ADVANCE_OK"
    HOLD = "HOLD"
    ROLLBACK = "ROLLBACK"
    BLOCK = "BLOCK"


@dataclass(frozen=True)
class CausalEvidenceEnvelope:
    did_state: str
    parallel_trends_state: str
    event_study: EventStudyAssessment
    upstream_cap: float


@dataclass(frozen=True)
class CausalAdvanceAssessment:
    decision: CausalAdvanceDecision
    allowed_cap: float
    reason: str


def assess_causal_advance(evidence: CausalEvidenceEnvelope) -> CausalAdvanceAssessment:
    cap = max(0.0, evidence.upstream_cap)

    if evidence.event_study.state in {EventStudyState.FAIL, EventStudyState.CONTAMINATED}:
        return CausalAdvanceAssessment(CausalAdvanceDecision.ROLLBACK, 0.0, "pre-rollout placebo/event-study failure")
    if evidence.event_study.state is EventStudyState.INSUFFICIENT:
        return CausalAdvanceAssessment(CausalAdvanceDecision.BLOCK, 0.0, "insufficient event-study evidence")
    if evidence.event_study.state is EventStudyState.WATCH:
        return CausalAdvanceAssessment(CausalAdvanceDecision.HOLD, min(cap, 0.01), "event-study pre-effect requires additional observation")

    did = evidence.did_state.upper()
    trends = evidence.parallel_trends_state.upper()

    if did in {"DEGRADED", "CONTAMINATED"} or trends in {"FAIL", "CONTAMINATED"}:
        return CausalAdvanceAssessment(CausalAdvanceDecision.ROLLBACK, 0.0, "causal evidence failed")
    if did in {"INSUFFICIENT"} or trends in {"INSUFFICIENT"}:
        return CausalAdvanceAssessment(CausalAdvanceDecision.BLOCK, 0.0, "causal evidence incomplete")
    if did in {"NEUTRAL"} or trends in {"WATCH"}:
        return CausalAdvanceAssessment(CausalAdvanceDecision.HOLD, min(cap, 0.01), "causal evidence not strong enough to advance")
    if did == "IMPROVED" and trends == "PASS":
        return CausalAdvanceAssessment(CausalAdvanceDecision.ADVANCE_OK, cap, "DiD, parallel-trends and placebo checks agree")

    return CausalAdvanceAssessment(CausalAdvanceDecision.BLOCK, 0.0, "unknown causal evidence state")
