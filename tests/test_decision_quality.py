from services.veto_intelligence.veto_intelligence.decision_quality import (
    DecisionQualityInputs,
    score_decision_quality,
)


def good_inputs(**overrides):
    values = dict(
        n_closed_loop=200,
        calibration_error=0.04,
        mean_coverage=0.91,
        mean_realized_net_edge_bps=18.0,
        positive_net_edge_rate=0.64,
        false_veto_rate=0.18,
        avoided_loss_rate=0.67,
        execution_prediction_error_bps=1.5,
        regime_positive_rate=0.75,
        regime_count=4,
    )
    values.update(overrides)
    return DecisionQualityInputs(**values)


def test_overall_score_is_hidden_when_sample_is_small():
    score = score_decision_quality(good_inputs(n_closed_loop=20))
    assert score.sample_status == "INSUFFICIENT"
    assert score.overall_score is None


def test_good_verified_track_record_produces_observed_score():
    score = score_decision_quality(good_inputs())
    assert score.sample_status == "OBSERVED"
    assert score.overall_score is not None
    assert score.overall_score > 60


def test_catastrophic_execution_cannot_be_hidden_by_other_components():
    score = score_decision_quality(good_inputs(execution_prediction_error_bps=25.0))
    assert score.sample_status == "OBSERVED"
    assert score.execution_score == 0.0
    assert score.overall_score <= 35.0
    assert "execution" in score.weaknesses


def test_missing_required_component_keeps_score_insufficient():
    score = score_decision_quality(good_inputs(mean_coverage=None))
    assert score.sample_status == "INSUFFICIENT"
    assert score.overall_score is None
