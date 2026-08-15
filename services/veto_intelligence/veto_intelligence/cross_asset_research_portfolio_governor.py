from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Sequence

from .cross_asset_experiment_capital_allocator import (
    ResearchCapitalPlan,
    ResearchCapitalRequest,
    allocate_research_capital,
)
from .cross_asset_research_cluster_guard import (
    ClusterExposurePlan,
    ResearchRiskFingerprint,
    apply_research_cluster_caps,
)


@dataclass(frozen=True)
class GovernedResearchAllocation:
    experiment_id: str
    pre_cluster_multiplier: Decimal
    final_multiplier: Decimal
    reason: str


@dataclass(frozen=True)
class ResearchPortfolioDecision:
    capital_plan: ResearchCapitalPlan
    cluster_plan: ClusterExposurePlan
    final_allocations: tuple[GovernedResearchAllocation, ...]
    final_total_multiplier: Decimal


def govern_research_portfolio(
    requests: Sequence[ResearchCapitalRequest],
    fingerprints: Sequence[ResearchRiskFingerprint],
    *,
    global_budget: Decimal = Decimal("0.15"),
    max_per_experiment: Decimal = Decimal("0.05"),
    max_per_family: Decimal = Decimal("0.08"),
    cluster_cap: Decimal = Decimal("0.06"),
) -> ResearchPortfolioDecision:
    """Compose experiment-level, family, global and correlated-cluster SHADOW risk caps."""
    capital = allocate_research_capital(
        requests,
        global_budget=global_budget,
        max_per_experiment=max_per_experiment,
        max_per_family=max_per_family,
    )
    pre_cluster = {x.experiment_id: x.allocated_multiplier for x in capital.allocations}
    clusters = apply_research_cluster_caps(pre_cluster, fingerprints, cluster_cap=cluster_cap)

    cluster_by_id = {x.experiment_id: x for x in clusters.allocations}
    final: list[GovernedResearchAllocation] = []
    for allocation in capital.allocations:
        cluster = cluster_by_id.get(allocation.experiment_id)
        output = Decimal("0") if cluster is None else Decimal(cluster.output_multiplier)
        if output > allocation.allocated_multiplier:
            output = Decimal(allocation.allocated_multiplier)
        reason = (
            allocation.reason
            if output == allocation.allocated_multiplier
            else f"{allocation.reason}; then reduced by correlated research exposure governance"
        )
        final.append(
            GovernedResearchAllocation(
                allocation.experiment_id,
                Decimal(allocation.allocated_multiplier),
                output,
                reason,
            )
        )

    total = sum((x.final_multiplier for x in final), Decimal("0"))
    # Defense in depth: downstream composition must never exceed the global allocator budget.
    if total > Decimal(global_budget):
        raise RuntimeError("research portfolio governor exceeded global research-risk budget")

    return ResearchPortfolioDecision(capital, clusters, tuple(final), total)
