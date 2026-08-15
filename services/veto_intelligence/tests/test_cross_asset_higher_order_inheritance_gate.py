from decimal import Decimal

from veto_intelligence.cross_asset_higher_order_inheritance_gate import (
    HigherOrderBundleStability,
    assess_higher_order_bundle_stability,
    assess_higher_order_inheritance,
)
from veto_intelligence.cross_asset_mutation_higher_order_interactions import (
    HigherOrderInteraction,
    HigherOrderInteractionAssessment,
)


def assessment(required=(("A", "B", "C"),), blocked=()):
    return HigherOrderInteractionAssessment(
        "COMPLETE",
        Decimal("0"),
        (
            HigherOrderInteraction(("A", "B", "C"), 3, Decimal("1.5"), Decimal("2"), True, False),
        ),
        required,
        blocked,
        "test",
    )


def test_partial_atomic_bundle_is_blocked():
    decision = assess_higher_order_inheritance(
        assessment(),
        proposed_dimensions=("A", "B"),
        stability=(HigherOrderBundleStability(("A", "B", "C"), 4, Decimal("1"), Decimal("1.2"), Decimal("0.8"), "STABLE"),),
        upstream_research_cap=Decimal("0.10"),
    )
    assert decision.state == "BLOCK"
    assert decision.research_size_cap == 0


def test_stable_atomic_bundle_gets_tiny_research_only():
    stability = assess_higher_order_bundle_stability(
        ("A", "B", "C"),
        (Decimal("1.2"), Decimal("0.9"), Decimal("1.4"), Decimal("0.8")),
    )
    decision = assess_higher_order_inheritance(
        assessment(),
        proposed_dimensions=("A", "B", "C"),
        stability=(stability,),
        upstream_research_cap=Decimal("0.08"),
    )
    assert decision.state == "ALLOW_RESEARCH"
    assert decision.atomic_bundles == (("A", "B", "C"),)
    assert decision.research_size_cap == Decimal("0.03")


def test_fragile_bundle_is_reduced_to_one_point_five_percent():
    stability = HigherOrderBundleStability(
        ("A", "B", "C"), 4, Decimal("0.50"), Decimal("0.4"), Decimal("-0.2"), "FRAGILE"
    )
    decision = assess_higher_order_inheritance(
        assessment(),
        proposed_dimensions=("A", "B", "C"),
        stability=(stability,),
        upstream_research_cap=Decimal("0.10"),
    )
    assert decision.state == "REDUCE_RESEARCH"
    assert decision.research_size_cap == Decimal("0.015")


def test_collapsed_bundle_is_blocked():
    stability = HigherOrderBundleStability(
        ("A", "B", "C"), 4, Decimal("0.25"), Decimal("-0.2"), Decimal("-1"), "COLLAPSED"
    )
    decision = assess_higher_order_inheritance(
        assessment(),
        proposed_dimensions=("A", "B", "C"),
        stability=(stability,),
        upstream_research_cap=Decimal("0.10"),
    )
    assert decision.state == "BLOCK"


def test_destructive_bundle_overrides_positive_components():
    a = assessment(required=(), blocked=(("A", "B", "C"),))
    decision = assess_higher_order_inheritance(
        a,
        proposed_dimensions=("A", "B", "C"),
        stability=(),
        upstream_research_cap=Decimal("0.10"),
    )
    assert decision.state == "BLOCK"
    assert decision.research_size_cap == 0


def test_upstream_cap_can_only_be_reduced_never_increased():
    stability = HigherOrderBundleStability(
        ("A", "B", "C"), 4, Decimal("1"), Decimal("1"), Decimal("0.8"), "STABLE"
    )
    decision = assess_higher_order_inheritance(
        assessment(),
        proposed_dimensions=("A", "B", "C"),
        stability=(stability,),
        upstream_research_cap=Decimal("0.02"),
    )
    assert decision.research_size_cap == Decimal("0.02")
