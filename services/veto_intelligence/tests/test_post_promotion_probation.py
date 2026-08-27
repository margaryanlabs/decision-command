from veto_intelligence.post_promotion_probation import ProbationInputs, assess_post_promotion_probation


def base(**overrides):
    values = dict(
        baseline_cases=60,
        baseline_effectiveness_rate=0.78,
        baseline_regression_rate=0.08,
        baseline_median_recovery_hours=36.0,
        observed_cases=20,
        observed_effectiveness_rate=0.80,
        observed_regression_rate=0.07,
        observed_median_recovery_hours=34.0,
        min_cases=10,
    )
    values.update(overrides)
    return ProbationInputs(**values)


def test_probation_is_pending_when_sample_is_too_small():
    result = assess_post_promotion_probation(base(observed_cases=4))
    assert result.state == "PENDING_EVIDENCE"
    assert result.evidence_complete is False


def test_probation_is_on_track_inside_frozen_baseline_guardrails():
    result = assess_post_promotion_probation(base())
    assert result.state == "ON_TRACK"
    assert result.evidence_complete is True
    assert result.effectiveness_delta is not None and result.effectiveness_delta > 0
    assert result.regression_delta is not None and result.regression_delta < 0


def test_probation_enters_watch_on_moderate_effectiveness_drop():
    result = assess_post_promotion_probation(base(observed_effectiveness_rate=0.69))
    assert result.state == "WATCH"
    assert result.evidence_complete is True


def test_probation_opens_rollback_review_on_severe_regression_increase():
    result = assess_post_promotion_probation(base(observed_regression_rate=0.20))
    assert result.state == "ROLLBACK_REVIEW"
    assert result.evidence_complete is True


def test_probation_opens_rollback_review_on_severe_effectiveness_drop():
    result = assess_post_promotion_probation(base(observed_effectiveness_rate=0.60))
    assert result.state == "ROLLBACK_REVIEW"


def test_slow_recovery_can_trigger_watch_without_false_rollback():
    result = assess_post_promotion_probation(base(observed_median_recovery_hours=65.0))
    assert result.state == "WATCH"
