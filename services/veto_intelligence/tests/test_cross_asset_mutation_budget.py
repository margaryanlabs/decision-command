from decimal import Decimal

from veto_intelligence.cross_asset_mutation_budget import assess_mutation_budget
from veto_intelligence.cross_asset_policy_lineage import MutationDistanceAssessment


def mutation(state="MATERIAL", structural="0.30", parameter="0.20", dims=("ENTRY", "STOP"), allowed=True):
    return MutationDistanceAssessment(
        state,
        Decimal(structural),
        Decimal(parameter),
        tuple(dims),
        allowed,
        "test",
    )


def test_two_dimension_change_is_controlled():
    out = assess_mutation_budget(mutation())
    assert out.state == "CONTROLLED"
    assert out.research_size_cap == Decimal("0.10")


def test_too_narrow_mutation_is_rejected():
    out = assess_mutation_budget(mutation(state="COSMETIC", structural="0.08", dims=("STOP",), allowed=False))
    assert out.state == "TOO_NARROW"
    assert out.research_size_cap == 0


def test_too_broad_rewrite_is_rejected():
    out = assess_mutation_budget(
        mutation(structural="0.85", parameter="0.80", dims=("ENTRY", "REGIME", "SIZING", "LEVERAGE", "STOP", "TARGET", "EXECUTION"))
    )
    assert out.state == "TOO_BROAD"
    assert out.research_size_cap == 0


def test_four_dimensions_get_smaller_research_cap():
    out = assess_mutation_budget(
        mutation(structural="0.45", parameter="0.35", dims=("ENTRY", "REGIME", "STOP", "EXECUTION"))
    )
    assert out.state == "CONTROLLED"
    assert out.research_size_cap == Decimal("0.05")
