from decimal import Decimal

from veto_intelligence.cross_asset_research_experiment_designer import (
    ResearchQuestion,
    design_research_experiments,
)


def q(qid="q1", **kwargs):
    data = dict(
        question_id=qid,
        hypothesis="treatment improves residual edge",
        control_policy_id="control-v1",
        treatment_policy_id="treatment-v2",
        symbol="BTCUSDT",
        regime="FOMC",
        entry_family="BREAKOUT",
        execution_family="EVENT_EXECUTION",
        planned_risk_multiplier=Decimal("0.02"),
        expected_episodes=90,
        expected_information_gain=Decimal("0.8"),
    )
    data.update(kwargs)
    return ResearchQuestion(**data)


def test_valid_question_produces_bounded_spec():
    spec = design_research_experiments([q()])[0]
    assert spec.state == "DESIGNED"
    assert spec.max_risk_multiplier <= Decimal("0.025")
    assert spec.scheduled_looks[-1] == spec.required_episodes
    assert len(spec.scheduled_looks) >= 2


def test_same_control_and_treatment_is_blocked():
    spec = design_research_experiments([q(control_policy_id="same", treatment_policy_id="same")])[0]
    assert spec.state == "BLOCKED"
    assert spec.max_risk_multiplier == 0


def test_duplicate_question_id_is_blocked_for_all_duplicates():
    specs = design_research_experiments([q("dup"), q("dup")])
    assert all(x.state == "BLOCKED" for x in specs)


def test_risk_cap_is_never_exceeded():
    spec = design_research_experiments([q(planned_risk_multiplier=Decimal("0.10"))], max_risk_multiplier=Decimal("0.015"))[0]
    assert spec.max_risk_multiplier == Decimal("0.015")


def test_incomplete_risk_fingerprint_is_blocked():
    spec = design_research_experiments([q(symbol="")])[0]
    assert spec.state == "BLOCKED"


def test_zero_planned_risk_blocks_design():
    spec = design_research_experiments([q(planned_risk_multiplier=Decimal("0"))])[0]
    assert spec.state == "BLOCKED"
