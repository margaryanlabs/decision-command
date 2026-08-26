from veto_intelligence.hypothesis_shadow import compare_shadow,evaluation_target,replay_with_prior


def test_replay_same_prior_reproduces_posterior():
    posterior=replay_with_prior(baseline_prior=0.50,challenger_prior=0.50,observed_posterior=0.72)
    assert abs(posterior-0.72)<1e-9


def test_higher_prior_moves_posterior_without_reusing_outcome():
    challenger=replay_with_prior(baseline_prior=0.50,challenger_prior=0.58,observed_posterior=0.65)
    assert challenger>0.65
    assert challenger<1.0


def test_ambiguous_outcome_is_not_scored():
    assert evaluation_target(
        association_label="INCONCLUSIVE",outcome_classification="NON_MATERIAL",materiality=0.2,
    ) is None


def test_useful_supported_case_scores_toward_one():
    result=compare_shadow(
        baseline_prior=0.50,challenger_prior=0.58,observed_posterior=0.70,
        association_label="SUPPORTED_WITH_USEFUL_OUTCOME",
        outcome_classification="USEFUL_EARLY_SIGNAL",materiality=0.8,
    )
    assert result.evaluation_target==1.0
    assert result.challenger_posterior>result.observed_posterior
    assert result.challenger_brier is not None
    assert result.baseline_brier is not None
    assert result.challenger_brier<result.baseline_brier
    assert result.delta_brier is not None and result.delta_brier>0


def test_false_alarm_penalizes_higher_challenger_prior():
    result=compare_shadow(
        baseline_prior=0.50,challenger_prior=0.60,observed_posterior=0.70,
        association_label="SUPPORTED_WITH_FALSE_ALARM",
        outcome_classification="FALSE_ALARM",materiality=0.1,
    )
    assert result.evaluation_target==0.0
    assert result.challenger_brier is not None and result.baseline_brier is not None
    assert result.challenger_brier>result.baseline_brier
    assert result.delta_brier is not None and result.delta_brier<0
