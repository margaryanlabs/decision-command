from veto_intelligence.personal_edge import (
    BehavioralObservation,
    BehavioralSegmentPerformance,
    PersonalRiskContext,
    assess_personal_risk,
    summarize_segment,
)


def _obs(i:int,r:float)->BehavioralObservation:
    return BehavioralObservation(
        user_id="u",account_id="a",decision_id=str(i),strategy_tag="breakout",market_regime="HIGH_VOL",
        leverage=3.2,planned_risk_pct=2.2,pretrade_drawdown_pct=-2.5,prior_win_streak=0,
        prior_loss_streak=2,realized_r=r,net_return_bps=r*100,
    )


def test_segment_suppressed_before_minimum_sample():
    perf=summarize_segment("LEVERAGE:GE3X",[_obs(i,-0.5) for i in range(12)],minimum_sample=30)
    assert perf.sample_status == "INSUFFICIENT"
    assert perf.expectancy_r is None


def test_sparse_history_cannot_create_veto():
    ctx=PersonalRiskContext(4.0,3.0,-4.0,0,3,"HIGH_VOL","breakout")
    perf={"LEVERAGE:GE3X":BehavioralSegmentPerformance("LEVERAGE:GE3X",80,0.2,-0.4,-40,"OBSERVED")}
    result=assess_personal_risk(ctx,perf,minimum_confident_segments=2)
    assert result.state == "INSUFFICIENT_HISTORY"


def test_repeated_negative_personal_segments_can_veto():
    ctx=PersonalRiskContext(4.0,3.0,-4.0,0,3,"HIGH_VOL","breakout")
    perf={
        "LEVERAGE:GE3X":BehavioralSegmentPerformance("LEVERAGE:GE3X",80,0.25,-0.32,-35,"OBSERVED"),
        "DRAWDOWN:DD_2_5":BehavioralSegmentPerformance("DRAWDOWN:DD_2_5",70,0.30,-0.24,-26,"OBSERVED"),
        "AFTER_LOSS_STREAK_GE2":BehavioralSegmentPerformance("AFTER_LOSS_STREAK_GE2",65,0.28,-0.27,-28,"OBSERVED"),
    }
    result=assess_personal_risk(ctx,perf)
    assert result.state == "VETO"
    assert result.confidence >= 0.60


def test_positive_personal_history_does_not_create_enter_signal():
    ctx=PersonalRiskContext(1.2,0.5,0.0,0,0,"TREND","breakout")
    perf={
        "REGIME:TREND":BehavioralSegmentPerformance("REGIME:TREND",100,0.65,0.30,31,"OBSERVED"),
        "STRATEGY:BREAKOUT":BehavioralSegmentPerformance("STRATEGY:BREAKOUT",100,0.62,0.25,25,"OBSERVED"),
    }
    result=assess_personal_risk(ctx,perf)
    assert result.state == "CLEAR"
