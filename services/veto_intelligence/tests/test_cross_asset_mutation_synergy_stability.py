from decimal import Decimal

from veto_intelligence.cross_asset_mutation_attribution import ComponentAttribution, MutationAttributionAssessment
from veto_intelligence.cross_asset_mutation_inheritance_gate import assess_mutation_inheritance
from veto_intelligence.cross_asset_mutation_synergy import assess_mutation_synergy
from veto_intelligence.cross_asset_mutation_synergy_stability import SynergySliceObservation, assess_synergy_stability
from veto_intelligence.cross_asset_mutation_synergy_stability_gate import apply_synergy_stability_gate


def bundle_base():
    attribution = MutationAttributionAssessment(
        "COMPLETE", Decimal("0"), Decimal("2"), Decimal("2"), Decimal("0"),
        (
            ComponentAttribution("ENTRY", Decimal("0.3"), Decimal("0.5"), False),
            ComponentAttribution("EXECUTION", Decimal("0.3"), Decimal("0.5"), False),
        ), "test",
    )
    synergy = assess_mutation_synergy(
        ("ENTRY", "EXECUTION"),
        {
            frozenset(): Decimal("0"),
            frozenset({"ENTRY"}): Decimal("0.2"),
            frozenset({"EXECUTION"}): Decimal("0.1"),
            frozenset({"ENTRY", "EXECUTION"}): Decimal("2.0"),
        },
    )
    return assess_mutation_inheritance(
        attribution, proposed_dimensions=("ENTRY", "EXECUTION"), synergy=synergy
    )


def obs(key, interaction, pair, n=20):
    return SynergySliceObservation(key, Decimal(interaction), Decimal(pair), n)


def test_stable_synergy_preserves_bundle_cap():
    stability = assess_synergy_stability([
        obs("US", "1.2", "2.0"), obs("EU", "0.9", "1.6"), obs("ASIA", "0.7", "1.2"), obs("FOMC", "0.6", "1.1")
    ])
    assert stability.state == "STABLE"
    gated = apply_synergy_stability_gate(bundle_base(), stability)
    assert gated.state == "REDUCE"
    assert gated.research_size_cap == Decimal("0.05")


def test_fragile_synergy_is_tiny_research_only():
    stability = assess_synergy_stability([
        obs("US", "1.2", "2"), obs("EU", "0.4", "1"), obs("ASIA", "-0.4", "0.8"), obs("FOMC", "0.3", "0.7")
    ])
    assert stability.state == "FRAGILE"
    gated = apply_synergy_stability_gate(bundle_base(), stability)
    assert gated.state == "REDUCE"
    assert gated.research_size_cap == Decimal("0.025")


def test_collapsed_synergy_blocks_bundle():
    stability = assess_synergy_stability([
        obs("US", "0.5", "1"), obs("EU", "-1", "-0.2"), obs("ASIA", "-0.8", "0.1")
    ])
    assert stability.state == "COLLAPSED"
    gated = apply_synergy_stability_gate(bundle_base(), stability)
    assert gated.state == "BLOCK"
    assert gated.research_size_cap == 0


def test_thin_slice_history_fails_closed():
    stability = assess_synergy_stability([
        obs("US", "1", "2", 5), obs("EU", "1", "2", 5), obs("ASIA", "1", "2", 5)
    ])
    assert stability.state == "INSUFFICIENT"
    gated = apply_synergy_stability_gate(bundle_base(), stability)
    assert gated.state == "BLOCK"
