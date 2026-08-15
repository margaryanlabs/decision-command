from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal, Sequence

from .cross_asset_context_retirement import ContextRetirementAssessment
from .cross_asset_mutation_budget import MutationBudgetAssessment
from .cross_asset_policy_lineage import MutationDistanceAssessment
from .cross_asset_rebirth_provenance import RebirthProvenanceAssessment

ResearchState = Literal["QUEUED", "COLLECTING", "HOLDOUT", "READY_FOR_REBIRTH", "REJECTED", "BLOCKED"]


@dataclass(frozen=True)
class ResearchCandidate:
    lineage_id: str
    generation: int
    state: ResearchState
    fresh_samples: int = 0
    independent_holdout_windows: int = 0
    posterior_alive: Decimal = Decimal("0")
    holdout_passed: bool = False


@dataclass(frozen=True)
class ResearchQueueDecision:
    state: ResearchState
    lineage_id: str
    generation: int
    active_candidate_cap: int
    research_size_cap: Decimal
    reason: str


def assess_research_queue_candidate(
    retirement: ContextRetirementAssessment,
    *,
    candidate: ResearchCandidate,
    existing_candidates: Sequence[ResearchCandidate],
    provenance: RebirthProvenanceAssessment | None = None,
    mutation_distance: MutationDistanceAssessment | None = None,
    mutation_budget: MutationBudgetAssessment | None = None,
    max_active_candidates: int = 2,
    min_research_samples: int = 100,
    min_holdout_windows: int = 3,
    min_posterior: Decimal = Decimal("0.90"),
) -> ResearchQueueDecision:
    """Govern successor lineages for a retired context without creating a mutation lottery."""
    retired = retirement.retired_lineage_id
    if not retirement.tombstoned or retired is None:
        return ResearchQueueDecision(
            "BLOCKED", candidate.lineage_id, candidate.generation, max_active_candidates, Decimal("0"),
            "research replacement queue is only valid for a tombstoned context",
        )
    if not candidate.lineage_id or candidate.lineage_id == retired:
        return ResearchQueueDecision(
            "BLOCKED", candidate.lineage_id, candidate.generation, max_active_candidates, Decimal("0"),
            "successor lineage must be distinct from the retired lineage",
        )

    if mutation_distance is None:
        return ResearchQueueDecision(
            "BLOCKED", candidate.lineage_id, candidate.generation, max_active_candidates, Decimal("0"),
            "successor research requires an explicit structural mutation-distance assessment",
        )
    if not mutation_distance.rebirth_allowed or mutation_distance.state in {"IDENTICAL", "COSMETIC"}:
        return ResearchQueueDecision(
            "REJECTED", candidate.lineage_id, candidate.generation, max_active_candidates, Decimal("0"),
            f"candidate is not structurally distinct enough from the tombstoned policy: {mutation_distance.reason}",
        )

    if mutation_budget is None:
        return ResearchQueueDecision(
            "BLOCKED", candidate.lineage_id, candidate.generation, max_active_candidates, Decimal("0"),
            "successor research requires a mutation blast-radius assessment",
        )
    if mutation_budget.state != "CONTROLLED" or mutation_budget.research_size_cap <= 0:
        return ResearchQueueDecision(
            "REJECTED", candidate.lineage_id, candidate.generation, max_active_candidates, Decimal("0"),
            f"successor mutation budget is {mutation_budget.state.lower()}; {mutation_budget.reason}",
        )
    research_size_cap = mutation_budget.research_size_cap

    active_states = {"QUEUED", "COLLECTING", "HOLDOUT"}
    active = [c for c in existing_candidates if c.state in active_states and c.lineage_id != candidate.lineage_id]
    if len(active) >= max_active_candidates and candidate.state in active_states:
        return ResearchQueueDecision(
            "BLOCKED", candidate.lineage_id, candidate.generation, max_active_candidates, Decimal("0"),
            "active successor-candidate cap reached; additional mutation lottery is blocked",
        )

    same_lineage = [c for c in existing_candidates if c.lineage_id == candidate.lineage_id]
    if same_lineage and candidate.generation < max(c.generation for c in same_lineage):
        return ResearchQueueDecision(
            "BLOCKED", candidate.lineage_id, candidate.generation, max_active_candidates, Decimal("0"),
            "candidate generation is stale relative to the registered lineage history",
        )

    if provenance is not None and provenance.state == "CONTAMINATED":
        return ResearchQueueDecision(
            "REJECTED", candidate.lineage_id, candidate.generation, max_active_candidates, Decimal("0"),
            "candidate research packet is contaminated by invalid/foreign lineage evidence",
        )

    if candidate.fresh_samples < min_research_samples:
        return ResearchQueueDecision(
            "COLLECTING", candidate.lineage_id, candidate.generation, max_active_candidates, research_size_cap,
            "successor lineage is collecting fresh post-tombstone research episodes under a bounded mutation budget",
        )

    if candidate.independent_holdout_windows < min_holdout_windows or not candidate.holdout_passed:
        return ResearchQueueDecision(
            "HOLDOUT", candidate.lineage_id, candidate.generation, max_active_candidates, research_size_cap,
            "fresh research sample is sufficient; independent holdout validation remains incomplete",
        )

    if candidate.posterior_alive < min_posterior:
        return ResearchQueueDecision(
            "REJECTED", candidate.lineage_id, candidate.generation, max_active_candidates, Decimal("0"),
            "successor lineage failed posterior survival requirement after holdout",
        )

    if provenance is None or provenance.state != "CLEAR":
        return ResearchQueueDecision(
            "HOLDOUT", candidate.lineage_id, candidate.generation, max_active_candidates, research_size_cap,
            "candidate metrics are strong but clean successor provenance has not been confirmed",
        )

    return ResearchQueueDecision(
        "READY_FOR_REBIRTH", candidate.lineage_id, candidate.generation, max_active_candidates, research_size_cap,
        "successor lineage completed controlled mutation, fresh research, independent holdout, posterior and provenance gates",
    )
