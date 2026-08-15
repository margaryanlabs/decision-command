from decimal import Decimal

from veto_intelligence.cross_asset_mutation_attribution import ComponentAttribution, MutationAttributionAssessment
from veto_intelligence.cross_asset_mutation_inheritance_gate import assess_mutation_inheritance
from veto_intelligence.cross_asset_mutation_synergy import assess_mutation_synergy


def attribution(state="COMPLETE"):
    return MutationAttributionAssessment(
        state,
        Decimal("0"),
        Decimal("5"),
        Decimal("5"),
        Decimal("0"),
        (
            ComponentAttribution("ENTRY", Decimal("4"), Decimal("0.80"), True),
            ComponentAttribution("STOP", Decimal("-1"), Decimal("0"), False),
        ),
        "test",
    )


def weak_pair_attribution():
    return MutationAttributionAssessment(
        "COMPLETE", Decimal("0"), Decimal("2"), Decimal("2"), Decimal("0"),
        (
            ComponentAttribution("ENTRY", Decimal("0.3"), Decimal("0.50"), False),
            ComponentAttribution("EXECUTION", Decimal("0.3"), Decimal("0.50"), False),
        ),
        "test",
    )


def test_inheritance_strips_unsupported_component():
    decision = assess_mutation_inheritance(attribution(), proposed_dimensions=("ENTRY", "STOP"))
    assert decision.state == "REDUCE"
    assert decision.allowed_dimensions == ("ENTRY",)
    assert decision.blocked_dimensions == ("STOP",)
    assert decision.research_size_cap == Decimal("0.05")


def test_incomplete_attribution_blocks_inheritance():
    decision = assess_mutation_inheritance(attribution("INSUFFICIENT"), proposed_dimensions=("ENTRY",))
    assert decision.state == "BLOCK"
    assert decision.research_size_cap == 0


def test_all_supported_dimensions_can_continue():
    a = MutationAttributionAssessment(
        "COMPLETE", Decimal("0"), Decimal("5"), Decimal("5"), Decimal("0"),
        (
            ComponentAttribution("ENTRY", Decimal("3"), Decimal("0.60"), True),
            ComponentAttribution("EXECUTION", Decimal("2"), Decimal("0.40"), True),
        ),
        "test",
    )
    decision = assess_mutation_inheritance(a, proposed_dimensions=("ENTRY", "EXECUTION"))
    assert decision.state == "ALLOW"
    assert decision.research_size_cap == Decimal("0.10")


def test_weak_components_can_continue_only_as_proven_synergy_bundle():
    synergy = assess_mutation_synergy(
        ("ENTRY", "EXECUTION"),
        {
            frozenset(): Decimal("0"),
            frozenset({"ENTRY"}): Decimal("0.2"),
            frozenset({"EXECUTION"}): Decimal("0.1"),
            frozenset({"ENTRY", "EXECUTION"}): Decimal("2.0"),
        },
    )
    decision = assess_mutation_inheritance(
        weak_pair_attribution(),
        proposed_dimensions=("ENTRY", "EXECUTION"),
        synergy=synergy,
        upstream_research_size_cap=Decimal("0.075"),
    )
    assert decision.state == "REDUCE"
    assert decision.allowed_dimensions == ("ENTRY", "EXECUTION")
    assert decision.required_bundles == (("ENTRY", "EXECUTION"),)
    assert decision.research_size_cap == Decimal("0.05")


def test_one_leg_of_synergy_bundle_is_blocked():
    synergy = assess_mutation_synergy(
        ("ENTRY", "EXECUTION"),
        {
            frozenset(): Decimal("0"),
            frozenset({"ENTRY"}): Decimal("0.2"),
            frozenset({"EXECUTION"}): Decimal("0.1"),
            frozenset({"ENTRY", "EXECUTION"}): Decimal("2.0"),
        },
    )
    decision = assess_mutation_inheritance(
        weak_pair_attribution(), proposed_dimensions=("ENTRY",), synergy=synergy
    )
    assert decision.state == "BLOCK"
    assert decision.research_size_cap == 0


def test_antagonistic_pair_cannot_be_inherited_together():
    a = MutationAttributionAssessment(
        "COMPLETE", Decimal("0"), Decimal("2"), Decimal("2"), Decimal("0"),
        (
            ComponentAttribution("ENTRY", Decimal("1"), Decimal("0.50"), True),
            ComponentAttribution("STOP", Decimal("1"), Decimal("0.50"), True),
        ), "test",
    )
    synergy = assess_mutation_synergy(
        ("ENTRY", "STOP"),
        {
            frozenset(): Decimal("0"),
            frozenset({"ENTRY"}): Decimal("2"),
            frozenset({"STOP"}): Decimal("2"),
            frozenset({"ENTRY", "STOP"}): Decimal("2"),
        },
    )
    decision = assess_mutation_inheritance(a, proposed_dimensions=("ENTRY", "STOP"), synergy=synergy)
    assert decision.state == "BLOCK"
    assert decision.blocked_bundles == (("ENTRY", "STOP"),)


def test_synergy_never_raises_upstream_cap():
    synergy = assess_mutation_synergy(
        ("ENTRY", "EXECUTION"),
        {
            frozenset(): Decimal("0"),
            frozenset({"ENTRY"}): Decimal("0.2"),
            frozenset({"EXECUTION"}): Decimal("0.1"),
            frozenset({"ENTRY", "EXECUTION"}): Decimal("2.0"),
        },
    )
    decision = assess_mutation_inheritance(
        weak_pair_attribution(), proposed_dimensions=("ENTRY", "EXECUTION"), synergy=synergy,
        upstream_research_size_cap=Decimal("0.03"),
    )
    assert decision.research_size_cap == Decimal("0.03")
