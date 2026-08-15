from decimal import Decimal

from veto_intelligence.sequential_experiment_controller import (
    ChallengerEvidence,
    decide_sequential_experiment,
)


def ev(cid: str, sup: str, mat: str, n: int, gain: str, status: str = "ACTIVE"):
    return ChallengerEvidence(cid, Decimal(sup), Decimal(mat), n, Decimal(gain), status)


def test_continue_is_bounded_and_split_across_family():
    result = decide_sequential_experiment([
        ev("a", "0.70", "0.60", 20, "0.4"),
        ev("b", "0.65", "0.55", 20, "0.3"),
    ])
    assert result.action == "CONTINUE"
    assert result.challenger_allocation <= Decimal("0.05")
    assert result.incumbent_allocation >= Decimal("0.95")


def test_bad_challenger_stops_early_after_min_pairs():
    result = decide_sequential_experiment([ev("a", "0.05", "0.05", 35, "-1.2")])
    assert result.action == "STOP_REJECT"
    assert result.challenger_id == "a"


def test_strong_challenger_can_promote_shadow():
    result = decide_sequential_experiment([ev("a", "0.995", "0.97", 80, "1.4")])
    assert result.action == "STOP_PROMOTE_SHADOW"


def test_multiple_testing_raises_promotion_bar():
    challengers = [
        ev("a", "0.980", "0.95", 80, "1.2"),
        ev("b", "0.60", "0.50", 80, "0.2"),
        ev("c", "0.55", "0.45", 80, "0.1"),
    ]
    result = decide_sequential_experiment(challengers)
    assert result.action == "CONTINUE"
