from veto_intelligence.cross_asset_experiment_family_registry import (
    register_experiment_family,
    verify_frozen_family,
)


def test_register_and_freeze_exact_family():
    r = register_experiment_family("fam", ("a", "b", "c"))
    assert r.state == "REGISTERED"
    frozen = verify_frozen_family(r, ("c", "b", "a"))
    assert frozen.state == "FROZEN"


def test_posthoc_family_expansion_is_invalid():
    r = register_experiment_family("fam", ("a", "b"))
    checked = verify_frozen_family(r, ("a", "b", "winner-after-looking"))
    assert checked.state == "INVALID"


def test_posthoc_omission_is_invalid():
    r = register_experiment_family("fam", ("a", "b", "c"))
    checked = verify_frozen_family(r, ("a", "b"))
    assert checked.state == "INVALID"


def test_registration_over_budget_is_invalid():
    r = register_experiment_family("fam", tuple(str(i) for i in range(25)), experiment_budget=24)
    assert r.state == "INVALID"
