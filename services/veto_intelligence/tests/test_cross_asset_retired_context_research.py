from decimal import Decimal

from veto_intelligence.cross_asset_context_retirement import ContextRetirementAssessment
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


def test_active_candidate_cap_blocks_mutation_lottery():
    existing = [
        ResearchCandidate("policy-v2", 1, "COLLECTING", 20),
        ResearchCandidate("policy-v3", 1, "HOLDOUT", 120, 2, Decimal("0.92"), False),
    ]
    decision = assess_research_queue_candidate(
        retired(), candidate=ResearchCandidate("policy-v4", 1, "QUEUED"), existing_candidates=existing
    )
    assert decision.state == "BLOCKED"


def test_candidate_advances_collecting_then_holdout():
    collecting = assess_research_queue_candidate(
        retired(), candidate=ResearchCandidate("policy-v2", 1, "COLLECTING", 80), existing_candidates=[]
    )
    assert collecting.state == "COLLECTING"

    holdout = assess_research_queue_candidate(
        retired(),
        candidate=ResearchCandidate("policy-v2", 1, "HOLDOUT", 120, 2, Decimal("0.95"), False),
        existing_candidates=[],
    )
    assert holdout.state == "HOLDOUT"


def test_candidate_requires_clean_provenance_for_rebirth_ready():
    candidate = ResearchCandidate("policy-v2", 1, "HOLDOUT", 120, 4, Decimal("0.94"), True)
    no_provenance = assess_research_queue_candidate(retired(), candidate=candidate, existing_candidates=[])
    assert no_provenance.state == "HOLDOUT"

    ready = assess_research_queue_candidate(
        retired(), candidate=candidate, existing_candidates=[], provenance=clear_provenance()
    )
    assert ready.state == "READY_FOR_REBIRTH"


def test_weak_posterior_is_rejected_after_holdout():
    candidate = ResearchCandidate("policy-v2", 1, "HOLDOUT", 120, 4, Decimal("0.70"), True)
    decision = assess_research_queue_candidate(
        retired(), candidate=candidate, existing_candidates=[], provenance=clear_provenance()
    )
    assert decision.state == "REJECTED"
