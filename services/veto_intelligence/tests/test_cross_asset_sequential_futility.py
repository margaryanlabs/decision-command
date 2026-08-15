from decimal import Decimal

from veto_intelligence.cross_asset_sequential_futility import (
    SequentialFutilityEvidence,
    assess_sequential_futility,
)


def ev(look, effect="0.5", posterior="0.1", downside="-1", reversal="0.2"):
    return SequentialFutilityEvidence(
        look_index=look,
        total_planned_looks=3,
        effect_bps=Decimal(effect),
        posterior_probability_material_edge=Decimal(posterior),
        expected_downside_bps=Decimal(downside),
        reversal_probability=Decimal(reversal),
    )


def test_first_look_does_not_kill_on_futility_alone():
    d = assess_sequential_futility(ev(1))
    assert d.state == "CONTINUE"
    assert d.terminate_experiment is False


def test_second_look_can_stop_for_futility():
    d = assess_sequential_futility(ev(2))
    assert d.state == "FUTILITY"
    assert d.terminate_experiment is True
    assert d.size_multiplier == 0


def test_harm_boundary_stops_immediately():
    d = assess_sequential_futility(ev(1, downside="-7"))
    assert d.state == "HARM"
    assert d.terminate_experiment is True


def test_high_reversal_probability_is_harm():
    d = assess_sequential_futility(ev(1, reversal="0.60"))
    assert d.state == "HARM"


def test_material_posterior_keeps_experiment_alive():
    d = assess_sequential_futility(ev(2, effect="1.5", posterior="0.60"))
    assert d.state == "CONTINUE"
