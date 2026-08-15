from decimal import Decimal

from veto_intelligence.cross_asset_mutation_higher_order_interactions import assess_higher_order_interactions


def q(values):
    return {frozenset(k): Decimal(str(v)) for k, v in values.items()}


def test_detects_irreducible_triple_synergy():
    values = q({
        (): 0,
        ("A",): 0.2,
        ("B",): 0.1,
        ("C",): 0.2,
        ("A", "B"): 0.3,
        ("A", "C"): 0.4,
        ("B", "C"): 0.3,
        ("A", "B", "C"): 2.3,
    })
    a = assess_higher_order_interactions(("A", "B", "C"), values)
    triple = a.interactions[0]
    assert a.state == "COMPLETE"
    assert triple.order == 3
    assert triple.interaction_edge_bps == Decimal("1.8")
    assert triple.positive_synergy is True
    assert a.required_bundles == (("A", "B", "C"),)


def test_additive_triple_is_not_false_synergy():
    values = q({
        (): 0,
        ("A",): 1,
        ("B",): 2,
        ("C",): 3,
        ("A", "B"): 3,
        ("A", "C"): 4,
        ("B", "C"): 5,
        ("A", "B", "C"): 6,
    })
    a = assess_higher_order_interactions(("A", "B", "C"), values)
    assert a.interactions[0].interaction_edge_bps == Decimal("0")
    assert not a.required_bundles


def test_destructive_triple_is_blocked():
    values = q({
        (): 0,
        ("A",): 1,
        ("B",): 1,
        ("C",): 1,
        ("A", "B"): 2,
        ("A", "C"): 2,
        ("B", "C"): 2,
        ("A", "B", "C"): 1,
    })
    a = assess_higher_order_interactions(("A", "B", "C"), values)
    assert a.interactions[0].interaction_edge_bps == Decimal("-2")
    assert a.blocked_bundles == (("A", "B", "C"),)


def test_quad_detects_true_four_way_synergy():
    dims = ("A", "B", "C", "D")
    values = {frozenset(): Decimal("0")}
    for d in dims:
        values[frozenset({d})] = Decimal("0")
    for a in range(len(dims)):
        for b in range(a + 1, len(dims)):
            values[frozenset({dims[a], dims[b]})] = Decimal("0")
    for missing in dims:
        values[frozenset(x for x in dims if x != missing)] = Decimal("0")
    values[frozenset(dims)] = Decimal("2")
    a = assess_higher_order_interactions(dims, values)
    quad = next(x for x in a.interactions if x.order == 4)
    assert quad.interaction_edge_bps == Decimal("2")
    assert quad.positive_synergy is True
    assert ("A", "B", "C", "D") in a.required_bundles


def test_missing_lower_order_coalition_fails_closed():
    values = q({
        (): 0,
        ("A",): 1,
        ("B",): 1,
        ("C",): 1,
        ("A", "B"): 2,
        ("A", "C"): 2,
        ("A", "B", "C"): 3,
    })
    a = assess_higher_order_interactions(("A", "B", "C"), values)
    assert a.state == "INSUFFICIENT"
    assert not a.required_bundles
