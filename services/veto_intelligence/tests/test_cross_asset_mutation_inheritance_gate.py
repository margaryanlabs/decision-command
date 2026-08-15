from decimal import Decimal

from veto_intelligence.cross_asset_mutation_attribution import ComponentAttribution, MutationAttributionAssessment
from veto_intelligence.cross_asset_mutation_inheritance_gate import assess_mutation_inheritance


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
