from decimal import Decimal

from veto_intelligence.cross_asset_context_retirement import ContextRetirementAssessment
from veto_intelligence.cross_asset_mutation_budget import MutationBudgetAssessment
from veto_intelligence.cross_asset_policy_lineage import MutationDistanceAssessment
from veto_intelligence.cross_asset_rebirth_provenance import RebirthProvenanceAssessment
from veto_intelligence.cross_asset_retired_context_research import ResearchCandidate, assess_research_queue_candidate


def retired():
    return ContextRetirementAssessment(
        "RETIRED", True, "policy-v1", None, 100, 3, Decimal("0"), "retired"
    )


def clear_provenance():
    return RebirthProvenanceAssessment(
        "CLEAR", "policy-v2", 120, 4, 0, 0, Decimal("0"), "clean"
    )


def material_mutation():
    return MutationDistanceAssessment(
        "MATERIAL", Decimal("0.28"), Decimal("0.20"), ("ENTRY", "STOP"), True, "material"
    )


def controlled_budget():
    return MutationBudgetAssessment(
        "CONTROLLED", 2, Decimal("0.28"), Decimal("0.20"), Decimal("0.10"), "controlled"
    )


def kwargs():
    return {"mutation_distance": material_mutation(), "mutation_budget": controlled_budget()}


def test_active_candidate_cap_blocks_mutation_lottery():
    existing = [
        ResearchCandidate("policy-v2", 1, "COLLECTING", 20),
        ResearchCandidate("policy-v3", 1, "HOLDOUT", 120, 2, Decimal("0.92"), False),
    ]
    decision = assess_research_queue_candidate(
        retired(), candidate=ResearchCandidate("policy-v4", 1, "QUEUED"), existing_candidates=existing, **kwargs()
    )
    assert decision.state == "BLOCKED"


def test_candidate_advances_collecting_then_holdout():
    collecting = assess_research_queue_candidate(
        retired(), candidate=ResearchCandidate("policy-v2", 1, "COLLECTING", 80), existing_candidates=[], **kwargs()
    )
    assert collecting.state == "COLLECTING"
    assert collecting.research_size_cap == Decimal("0.10")

    holdout = assess_research_queue_candidate(
        retired(),
        candidate=ResearchCandidate("policy-v2", 1, "HOLDOUT", 120, 2, Decimal("0.95"), False),
        existing_candidates=[],
        **kwargs(),
    )
    assert holdout.state == "HOLDOUT"


def test_candidate_requires_clean_provenance_for_rebirth_ready():
    candidate = ResearchCandidate("policy-v2", 1, "HOLDOUT", 120, 4, Decimal("0.94"), True)
    no_provenance = assess_research_queue_candidate(retired(), candidate=candidate, existing_candidates=[], **kwargs())
    assert no_provenance.state == "HOLDOUT"

    ready = assess_research_queue_candidate(
        retired(), candidate=candidate, existing_candidates=[], provenance=clear_provenance(), **kwargs()
    )
    assert ready.state == "READY_FOR_REBIRTH"
    assert ready.research_size_cap == Decimal("0.10")


def test_weak_posterior_is_rejected_after_holdout():
    candidate = ResearchCandidate("policy-v2", 1, "HOLDOUT", 120, 4, Decimal("0.70"), True)
    decision = assess_research_queue_candidate(
        retired(), candidate=candidate, existing_candidates=[], provenance=clear_provenance(), **kwargs()
    )
    assert decision.state == "REJECTED"
