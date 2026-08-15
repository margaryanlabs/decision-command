from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal, Mapping, Sequence

from .cross_asset_research_knowledge_graph import KnowledgeEdge, KnowledgeNode

CriticalityState = Literal["LOW", "MEDIUM", "HIGH", "SYSTEMIC"]


@dataclass(frozen=True)
class StrategyKnowledgeDependency:
    strategy_id: str
    hypothesis_ids: tuple[str, ...]
    max_risk_multiplier: Decimal


@dataclass(frozen=True)
class KnowledgeCriticalityAssessment:
    hypothesis_id: str
    context_key: str
    state: CriticalityState
    direct_downstream_claims: int
    transitive_downstream_claims: int
    dependent_strategies: int
    dependent_risk_weight: Decimal
    blast_radius_score: Decimal
    max_drift_tolerance: Decimal
    max_revalidation_age_hours: int
    required_independent_windows: int
    reason: str


def _clamp01(value: Decimal) -> Decimal:
    return max(Decimal("0"), min(Decimal("1"), value))


def assess_knowledge_criticality(
    node: KnowledgeNode,
    all_nodes: Sequence[KnowledgeNode],
    edges: Sequence[KnowledgeEdge],
    strategy_dependencies: Sequence[StrategyKnowledgeDependency],
) -> KnowledgeCriticalityAssessment:
    """Score systemic importance of a knowledge claim from its downstream blast radius.

    Only DEPENDS_ON edges in the same context propagate criticality. The calculation is
    deliberately conservative: dependent strategy risk is capped at 1 per strategy and
    duplicated strategy IDs fail closed by taking the largest stated exposure once.
    """
    node_ids = {n.hypothesis_id for n in all_nodes if n.context_key == node.context_key}
    adjacency: dict[str, set[str]] = {nid: set() for nid in node_ids}
    for edge in edges:
        if edge.context_key != node.context_key or edge.relation != "DEPENDS_ON":
            continue
        # KnowledgeEdge semantics: source depends on target.
        if edge.source_hypothesis_id in node_ids and edge.target_hypothesis_id in node_ids:
            adjacency.setdefault(edge.target_hypothesis_id, set()).add(edge.source_hypothesis_id)

    direct = len(adjacency.get(node.hypothesis_id, set()))
    visited: set[str] = set()
    stack = list(adjacency.get(node.hypothesis_id, set()))
    while stack:
        current = stack.pop()
        if current in visited or current == node.hypothesis_id:
            continue
        visited.add(current)
        stack.extend(adjacency.get(current, set()))

    dependent: dict[str, Decimal] = {}
    impacted_hypotheses = visited | {node.hypothesis_id}
    for dep in strategy_dependencies:
        if not impacted_hypotheses.intersection(dep.hypothesis_ids):
            continue
        risk = _clamp01(Decimal(dep.max_risk_multiplier))
        dependent[dep.strategy_id] = max(dependent.get(dep.strategy_id, Decimal("0")), risk)

    strategy_count = len(dependent)
    risk_weight = sum(dependent.values(), Decimal("0"))

    # Saturating components prevent a huge graph from making the score unbounded.
    claim_component = _clamp01(Decimal(len(visited)) / Decimal("12"))
    strategy_component = _clamp01(Decimal(strategy_count) / Decimal("10"))
    risk_component = _clamp01(risk_weight / Decimal("2"))
    score = _clamp01(
        Decimal("0.35") * claim_component
        + Decimal("0.35") * strategy_component
        + Decimal("0.30") * risk_component
    )

    if score >= Decimal("0.80"):
        state: CriticalityState = "SYSTEMIC"
        drift = Decimal("0.05")
        age = 6
        windows = 6
    elif score >= Decimal("0.55"):
        state = "HIGH"
        drift = Decimal("0.08")
        age = 12
        windows = 5
    elif score >= Decimal("0.25"):
        state = "MEDIUM"
        drift = Decimal("0.15")
        age = 24
        windows = 4
    else:
        state = "LOW"
        drift = Decimal("0.25")
        age = 72
        windows = 3

    return KnowledgeCriticalityAssessment(
        hypothesis_id=node.hypothesis_id,
        context_key=node.context_key,
        state=state,
        direct_downstream_claims=direct,
        transitive_downstream_claims=len(visited),
        dependent_strategies=strategy_count,
        dependent_risk_weight=risk_weight,
        blast_radius_score=score,
        max_drift_tolerance=drift,
        max_revalidation_age_hours=age,
        required_independent_windows=windows,
        reason=(
            f"{state} knowledge criticality: {len(visited)} downstream claims, "
            f"{strategy_count} strategies, {risk_weight} aggregate bounded risk exposure"
        ),
    )
