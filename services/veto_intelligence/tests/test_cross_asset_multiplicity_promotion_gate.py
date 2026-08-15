from decimal import Decimal

from veto_intelligence.cross_asset_experiment_family_registry import (
    register_experiment_family,
    verify_frozen_family,
)
from veto_intelligence.cross_asset_experiment_multiplicity import (
    ExperimentHypothesis,
    assess_experiment_multiplicity,
)
from veto_intelligence.cross_asset_multiplicity_promotion_gate import assess_multiplicity_promotion


def frozen_family(ids=("a", "b")):
    r = register_experiment_family("fam", ids)
    return verify_frozen_family(r, ids)


def test_unfrozen_family_blocks_promotion():
    family = register_experiment_family("fam", ("a",))
    mult = assess_experiment_multiplicity([
        ExperimentHypothesis("a", "fam", Decimal("0.001"), Decimal("2"), 60)
    ])
    d = assess_multiplicity_promotion(family, mult)
    assert d.state == "BLOCK"


def test_fdr_pass_allows_only_standard_shadow_governance():
    family = frozen_family(("a", "b"))
    mult = assess_experiment_multiplicity([
        ExperimentHypothesis("a", "fam", Decimal("0.001"), Decimal("2"), 60),
        ExperimentHypothesis("b", "fam", Decimal("0.8"), Decimal("1"), 60),
    ])
    d = assess_multiplicity_promotion(family, mult)
    assert d.state == "ALLOW"
    assert d.may_continue_promotion is True
    assert d.size_multiplier == Decimal("0.05")


def test_near_budget_family_is_confirmation_only():
    ids = tuple(["winner"] + [f"n{i}" for i in range(18)])
    family = frozen_family(ids)
    hs = [ExperimentHypothesis("winner", "fam", Decimal("0.00001"), Decimal("2"), 60)]
    hs += [ExperimentHypothesis(f"n{i}", "fam", Decimal("0.9"), Decimal("1"), 60) for i in range(18)]
    mult = assess_experiment_multiplicity(hs, experiment_budget=24)
    d = assess_multiplicity_promotion(family, mult)
    assert d.state == "REDUCE"
    assert d.may_continue_promotion is False
    assert d.size_multiplier == Decimal("0.025")
