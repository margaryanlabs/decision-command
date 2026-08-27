from services.veto_intelligence.veto_intelligence.remediation_experiments import ExperimentPolicy, assign_experiment, should_pause_experiment


def policy(**kwargs):
    base=dict(experiment_id="exp-1",problem_class="SLA_BREACH",champion_playbook="A",challenger_playbook="B",rollout_pct=10.0,max_cases=50,min_cases_before_review=30,stop_regression_rate=0.2,eligibility={"severity":["HIGH","CRITICAL"]})
    base.update(kwargs)
    return ExperimentPolicy(**base)


def test_assignment_is_deterministic():
    p=policy()
    a=assign_experiment(p,"case-123",{"severity":"HIGH"})
    b=assign_experiment(p,"case-123",{"severity":"HIGH"})
    assert a.arm==b.arm
    assert a.bucket==b.bucket


def test_ineligible_case_stays_champion():
    result=assign_experiment(policy(),"case-1",{"severity":"LOW"})
    assert result.eligible is False
    assert result.arm=="CHAMPION"


def test_regression_guardrail_pauses_after_minimum_signal():
    pause,reason=should_pause_experiment(challenger_cases=5,challenger_regression_rate=0.25,stop_regression_rate=0.20)
    assert pause is True
    assert reason=="regression_stop_loss"


def test_guardrail_does_not_pause_on_tiny_sample():
    pause,_=should_pause_experiment(challenger_cases=4,challenger_regression_rate=1.0,stop_regression_rate=0.20)
    assert pause is False
