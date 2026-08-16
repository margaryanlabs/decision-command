from app.services.cross_asset_canary_event_study import EventStudyAssessment, EventStudyState
from app.services.cross_asset_canary_event_study_governor import (
    CausalAdvanceDecision,
    CausalEvidenceEnvelope,
    assess_causal_advance,
)


def es(state: EventStudyState) -> EventStudyAssessment:
    return EventStudyAssessment(state, 0.05, 0.8, 0.0625, 5, "test")


def test_advance_requires_all_three_causal_checks():
    result = assess_causal_advance(CausalEvidenceEnvelope("IMPROVED", "PASS", es(EventStudyState.PASS), 0.03))
    assert result.decision is CausalAdvanceDecision.ADVANCE_OK
    assert result.allowed_cap == 0.03


def test_placebo_failure_forces_rollback():
    result = assess_causal_advance(CausalEvidenceEnvelope("IMPROVED", "PASS", es(EventStudyState.FAIL), 0.05))
    assert result.decision is CausalAdvanceDecision.ROLLBACK
    assert result.allowed_cap == 0.0


def test_event_study_watch_cannot_increase_upstream_cap():
    result = assess_causal_advance(CausalEvidenceEnvelope("IMPROVED", "PASS", es(EventStudyState.WATCH), 0.006))
    assert result.decision is CausalAdvanceDecision.HOLD
    assert result.allowed_cap == 0.006


def test_parallel_trends_failure_rolls_back_even_with_good_did():
    result = assess_causal_advance(CausalEvidenceEnvelope("IMPROVED", "FAIL", es(EventStudyState.PASS), 0.05))
    assert result.decision is CausalAdvanceDecision.ROLLBACK


def test_insufficient_event_study_blocks():
    result = assess_causal_advance(CausalEvidenceEnvelope("IMPROVED", "PASS", es(EventStudyState.INSUFFICIENT), 0.05))
    assert result.decision is CausalAdvanceDecision.BLOCK
    assert result.allowed_cap == 0.0
