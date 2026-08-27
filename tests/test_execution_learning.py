from services.veto_intelligence.veto_intelligence.execution_learning import (
    ExecutionObservation, segment_key, summarize_execution_segment, learned_cost_adjustment_bps,
)
from services.veto_intelligence.veto_intelligence.execution_shadow import review_execution_challenger


def obs(realized=8.0,predicted=5.0,fill=1.0,adverse=1.0):
    return ExecutionObservation("binance","BTC","BUY",100_000,predicted,realized,fill,adverse,"TREND",14)


def test_sparse_segment_cannot_change_cost_model():
    key=segment_key(obs())
    perf=summarize_execution_segment(key,[obs() for _ in range(10)],minimum_sample=40)
    assert perf.sample_status == "INSUFFICIENT"
    assert learned_cost_adjustment_bps(perf) == 0.0


def test_systematic_underprediction_produces_bounded_positive_adjustment():
    key=segment_key(obs())
    perf=summarize_execution_segment(key,[obs(realized=9,predicted=5) for _ in range(50)],minimum_sample=40)
    assert perf.sample_status == "OBSERVED"
    assert learned_cost_adjustment_bps(perf) == 4.0


def test_challenger_requires_enough_sample():
    result=review_execution_challenger(n=30,baseline_realized_cost_bps=8,challenger_realized_cost_bps=5,
        baseline_fill_ratio=.99,challenger_fill_ratio=.99,baseline_adverse_selection_bps=1,challenger_adverse_selection_bps=1)
    assert result.state == "INSUFFICIENT"


def test_challenger_rejected_if_fill_quality_degrades():
    result=review_execution_challenger(n=150,baseline_realized_cost_bps=8,challenger_realized_cost_bps=5,
        baseline_fill_ratio=.99,challenger_fill_ratio=.90,baseline_adverse_selection_bps=1,challenger_adverse_selection_bps=1)
    assert result.state == "HOLD_SHADOW"


def test_good_challenger_reaches_promotion_review_only():
    result=review_execution_challenger(n=150,baseline_realized_cost_bps=8,challenger_realized_cost_bps=6,
        baseline_fill_ratio=.99,challenger_fill_ratio=.985,baseline_adverse_selection_bps=1,challenger_adverse_selection_bps=1.2)
    assert result.state == "PROMOTION_REVIEW"
