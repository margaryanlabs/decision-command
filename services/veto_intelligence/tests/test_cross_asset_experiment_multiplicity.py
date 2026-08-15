from decimal import Decimal

from veto_intelligence.cross_asset_experiment_multiplicity import (
    ExperimentHypothesis,
    assess_experiment_multiplicity,
)


def h(i, p, edge=1, n=60, family="fam-a"):
    return ExperimentHypothesis(str(i), family, Decimal(str(p)), Decimal(str(edge)), n)


def test_bh_fdr_keeps_only_family_level_discoveries():
    a = assess_experiment_multiplicity([
        h("a", "0.001", 2),
        h("b", "0.010", 1),
        h("c", "0.20", 3),
        h("d", "0.50", 4),
    ])
    assert a.state == "PASS"
    passed = [x.experiment_id for x in a.decisions if x.fdr_passed]
    assert passed == ["a", "b"]


def test_over_budget_family_is_blocked():
    xs = [h(i, "0.001") for i in range(25)]
    a = assess_experiment_multiplicity(xs, experiment_budget=24)
    assert a.state == "BLOCK"
    assert a.discoveries == 0


def test_mixed_families_fail_closed():
    a = assess_experiment_multiplicity([h("a", "0.001", family="x"), h("b", "0.001", family="y")])
    assert a.state == "BLOCK"


def test_tiny_effect_cannot_become_discovery():
    a = assess_experiment_multiplicity([h("a", "0.00001", edge="0.1")])
    assert a.state == "BLOCK"
    assert a.discoveries == 0


def test_thin_sample_cannot_become_discovery():
    a = assess_experiment_multiplicity([h("a", "0.00001", n=10)])
    assert a.state == "BLOCK"
    assert a.discoveries == 0


def test_near_budget_family_is_watch_even_with_discovery():
    xs = [h("winner", "0.00001", 2)] + [h(f"n{i}", "0.9", 1) for i in range(18)]
    a = assess_experiment_multiplicity(xs, experiment_budget=24)
    assert a.state == "WATCH"
    assert a.discoveries == 1
