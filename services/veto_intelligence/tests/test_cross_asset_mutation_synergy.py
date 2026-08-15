from decimal import Decimal

from veto_intelligence.cross_asset_mutation_synergy import assess_mutation_synergy


def test_weak_standalones_can_have_strong_pair_synergy():
    s = assess_mutation_synergy(
        ("ENTRY", "EXECUTION"),
        {
            frozenset(): Decimal("0"),
            frozenset({"ENTRY"}): Decimal("0.2"),
            frozenset({"EXECUTION"}): Decimal("0.1"),
            frozenset({"ENTRY", "EXECUTION"}): Decimal("2.0"),
        },
    )
    assert s.state == "COMPLETE"
    assert s.pairs[0].interaction_edge_bps == Decimal("1.7")
    assert s.required_bundles == (("ENTRY", "EXECUTION"),)


def test_additive_pair_has_no_synergy():
    s = assess_mutation_synergy(
        ("ENTRY", "STOP"),
        {
            frozenset(): Decimal("0"),
            frozenset({"ENTRY"}): Decimal("1"),
            frozenset({"STOP"}): Decimal("2"),
            frozenset({"ENTRY", "STOP"}): Decimal("3"),
        },
    )
    assert s.pairs[0].interaction_edge_bps == 0
    assert s.required_bundles == ()
    assert s.blocked_bundles == ()


def test_antagonistic_pair_is_explicitly_blocked():
    s = assess_mutation_synergy(
        ("ENTRY", "STOP"),
        {
            frozenset(): Decimal("0"),
            frozenset({"ENTRY"}): Decimal("2"),
            frozenset({"STOP"}): Decimal("2"),
            frozenset({"ENTRY", "STOP"}): Decimal("2"),
        },
    )
    assert s.pairs[0].interaction_edge_bps == Decimal("-2")
    assert s.blocked_bundles == (("ENTRY", "STOP"),)


def test_missing_pair_ablation_fails_closed():
    s = assess_mutation_synergy(
        ("ENTRY", "STOP"),
        {
            frozenset(): Decimal("0"),
            frozenset({"ENTRY"}): Decimal("1"),
            frozenset({"STOP"}): Decimal("1"),
        },
    )
    assert s.state == "INSUFFICIENT"
