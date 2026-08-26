from datetime import datetime, timezone

from veto_intelligence.decision_object import (
    ConfidenceDecomposition, Direction, DecisionState, StructuredDecision, TradeProposal,
)
from veto_intelligence.personal_edge import PersonalRiskAssessment
from veto_intelligence.personal_edge_bridge import apply_personal_edge


def _decision(state:DecisionState)->StructuredDecision:
    now=datetime.now(timezone.utc)
    return StructuredDecision(
        decision_id="d",proposal=TradeProposal("BTC",Direction.LONG,100,95,110,1000,10000,"1h"),
        created_at=now,expires_at=now,last_evaluated_at=now,regime_probabilities={"TREND":70},
        factor_scores=[],decision=state,confidence=ConfidenceDecomposition(70,70,70,70,70,70,"MODERATE"),
        evidence=[],counter_evidence=[],risks=[],reconsideration_conditions=[],event_risk={},
        execution_analysis={},portfolio_effect={},data_quality={},model_version="m",calculation_version="c",
    )


def test_clear_personal_edge_cannot_upgrade_wait_to_enter():
    original=_decision(DecisionState.WAIT)
    result=apply_personal_edge(original,PersonalRiskAssessment("CLEAR",0,0.9,(),()))
    assert result.decision == DecisionState.WAIT


def test_wait_personal_edge_downgrades_enter():
    original=_decision(DecisionState.ENTER)
    assessment=PersonalRiskAssessment("WAIT",35,0.7,("NEGATIVE_PERSONAL_EXPECTANCY_IN_MATCHED_SEGMENT",),("LEVERAGE:GE3X",))
    result=apply_personal_edge(original,assessment)
    assert result.decision == DecisionState.WAIT


def test_veto_personal_edge_blocks_enter():
    original=_decision(DecisionState.ENTER)
    assessment=PersonalRiskAssessment("VETO",75,0.8,("RECENT_LOSS_STREAK",),("AFTER_LOSS_STREAK_GE2","LEVERAGE:GE3X"))
    result=apply_personal_edge(original,assessment)
    assert result.decision == DecisionState.VETO


def test_sparse_history_has_no_effect():
    original=_decision(DecisionState.ENTER)
    result=apply_personal_edge(original,PersonalRiskAssessment("INSUFFICIENT_HISTORY",0,0,("PERSONAL_SAMPLE_INSUFFICIENT",),()))
    assert result.decision == DecisionState.ENTER
