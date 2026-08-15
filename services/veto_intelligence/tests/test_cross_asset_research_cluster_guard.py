from decimal import Decimal

from veto_intelligence.cross_asset_research_cluster_guard import (
    ResearchRiskFingerprint,
    apply_research_cluster_caps,
)


def fp(exp, symbol="BTCUSDT", regime="FOMC", entry="BREAKOUT", execution="EVENT"):
    return ResearchRiskFingerprint(exp, symbol, regime, entry, execution)


def by_id(plan):
    return {x.experiment_id: x for x in plan.allocations}


def test_same_economic_cluster_is_capped_across_experiment_ids():
    plan = apply_research_cluster_caps(
        {"a": Decimal("0.04"), "b": Decimal("0.04")},
        [fp("a"), fp("b")],
        cluster_cap=Decimal("0.06"),
    )
    allocations = by_id(plan)
    assert allocations["a"].output_multiplier == Decimal("0.04")
    assert allocations["b"].output_multiplier == Decimal("0.02")
    assert sum(plan.cluster_totals.values()) == Decimal("0.06")


def test_different_clusters_receive_independent_caps():
    plan = apply_research_cluster_caps(
        {"a": Decimal("0.04"), "b": Decimal("0.04")},
        [fp("a"), fp("b", symbol="ETHUSDT")],
        cluster_cap=Decimal("0.06"),
    )
    allocations = by_id(plan)
    assert allocations["a"].output_multiplier == Decimal("0.04")
    assert allocations["b"].output_multiplier == Decimal("0.04")


def test_missing_fingerprint_fails_closed():
    plan = apply_research_cluster_caps({"a": Decimal("0.03")}, [])
    allocation = by_id(plan)["a"]
    assert allocation.output_multiplier == 0
    assert allocation.cluster_key == "UNMAPPED"


def test_cluster_guard_never_increases_input_allocation():
    plan = apply_research_cluster_caps(
        {"a": Decimal("0.01")},
        [fp("a")],
        cluster_cap=Decimal("0.06"),
    )
    assert by_id(plan)["a"].output_multiplier == Decimal("0.01")
