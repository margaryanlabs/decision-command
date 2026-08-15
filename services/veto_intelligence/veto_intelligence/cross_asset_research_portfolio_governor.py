from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Mapping, Sequence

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
from .cross_asset_research_information_efficiency import ResearchInformationEfficiency
from .cross_asset_research_novelty_guard import ResearchNoveltyDecision


@dataclass(frozen=True)
class GovernedResearchAllocation:
    experiment_id: str
    pre_cluster_multiplier: Decimal
    pre_efficiency_multiplier: Decimal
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
    information_efficiency: Mapping[str, ResearchInformationEfficiency] | None = None,
    novelty: Mapping[str, ResearchNoveltyDecision] | None = None,
    global_budget: Decimal = Decimal("0.15"),
    max_per_experiment: Decimal = Decimal("0.05"),
    max_per_family: Decimal = Decimal("0.08"),
    cluster_cap: Decimal = Decimal("0.06"),
) -> ResearchPortfolioDecision:
    """Compose hard SHADOW research caps with active-learning opportunity-cost ceilings.

    Every downstream layer may only preserve or reduce risk. When efficiency or novelty
    governance is explicitly enabled, missing assessments fail closed to zero.
    """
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
        cluster_output = Decimal("0") if cluster is None else Decimal(cluster.output_multiplier)
        if cluster_output > allocation.allocated_multiplier:
            cluster_output = Decimal(allocation.allocated_multiplier)

        output = cluster_output
        reason_parts = [allocation.reason]
        if cluster_output < allocation.allocated_multiplier:
            reason_parts.append("reduced by correlated research exposure governance")

        if information_efficiency is not None:
            efficiency = information_efficiency.get(allocation.experiment_id)
            if efficiency is None:
                output = Decimal("0")
                reason_parts.append("missing information-efficiency assessment; active-learning layer fails closed")
            else:
                efficiency_cap = max(Decimal("0"), min(Decimal("1"), Decimal(efficiency.research_cap_multiplier)))
                efficient_output = cluster_output * efficiency_cap
                output = min(output, efficient_output)
                if output < cluster_output:
                    reason_parts.append(f"reduced by active-learning efficiency state {efficiency.state}")

        if novelty is not None:
            novelty_decision = novelty.get(allocation.experiment_id)
            if novelty_decision is None:
                output = Decimal("0")
                reason_parts.append("missing novelty assessment; marginal-learning layer fails closed")
            else:
                novelty_cap = max(Decimal("0"), min(Decimal("1"), Decimal(novelty_decision.novelty_multiplier)))
                novel_output = output * novelty_cap
                if novel_output < output:
                    reason_parts.append(f"reduced by research novelty state {novelty_decision.state}")
                output = min(output, novel_output)

        final.append(
            GovernedResearchAllocation(
                allocation.experiment_id,
                Decimal(allocation.allocated_multiplier),
                cluster_output,
                output,
                "; ".join(reason_parts),
            )
        )

    total = sum((x.final_multiplier for x in final), Decimal("0"))
    if total > Decimal(global_budget):
        raise RuntimeError("research portfolio governor exceeded global research-risk budget")

    return ResearchPortfolioDecision(capital, clusters, tuple(final), total)
