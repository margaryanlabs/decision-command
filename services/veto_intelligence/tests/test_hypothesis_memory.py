from veto_intelligence.hypothesis_memory import (
    HypothesisOutcomeAssociation,
    classify_hypothesis_association,
    summarize_hypothesis_performance,
)


def test_supported_hypothesis_with_useful_outcome_is_recorded():
    row=classify_hypothesis_association(
        hypothesis_id="h1",status="SUPPORTED",posterior_score=0.74,coverage=0.82,
        outcome_classification="USEFUL_EARLY_SIGNAL",materiality=0.77,
    )
    assert row.association_label == "SUPPORTED_WITH_USEFUL_OUTCOME"


def test_low_coverage_never_receives_hypothesis_credit():
    row=classify_hypothesis_association(
        hypothesis_id="h1",status="SUPPORTED",posterior_score=0.90,coverage=0.42,
        outcome_classification="USEFUL_EARLY_SIGNAL",materiality=0.90,
    )
    assert row.association_label == "INCONCLUSIVE"


def test_prior_is_not_suggested_before_minimum_sample():
    rows=[HypothesisOutcomeAssociation("h","SUPPORTED",0.7,0.8,"USEFUL_EARLY_SIGNAL",0.8,"SUPPORTED_WITH_USEFUL_OUTCOME") for _ in range(12)]
    result=summarize_hypothesis_performance("structural spot",rows,current_prior=0.5,minimum_sample=30)
    assert result.suggested_prior is None
    assert result.n == 12


def test_prior_shift_is_bounded_even_with_perfect_observations():
    rows=[HypothesisOutcomeAssociation("h","SUPPORTED",0.8,0.9,"USEFUL_EARLY_SIGNAL",0.9,"SUPPORTED_WITH_USEFUL_OUTCOME") for _ in range(80)]
    result=summarize_hypothesis_performance("structural spot",rows,current_prior=0.5,minimum_sample=30,max_prior_shift=0.12)
    assert result.suggested_prior is not None
    assert 0.5 <= result.suggested_prior <= 0.62


def test_false_alarms_can_only_lower_prior_within_bound():
    rows=[HypothesisOutcomeAssociation("h","SUPPORTED",0.8,0.9,"FALSE_ALARM",0.1,"SUPPORTED_WITH_FALSE_ALARM") for _ in range(80)]
    result=summarize_hypothesis_performance("squeeze",rows,current_prior=0.5,minimum_sample=30,max_prior_shift=0.12)
    assert result.suggested_prior is not None
    assert 0.38 <= result.suggested_prior <= 0.5
