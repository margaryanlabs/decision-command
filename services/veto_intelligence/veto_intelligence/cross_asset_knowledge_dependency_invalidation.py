from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal, Mapping, Sequence

from .cross_asset_research_knowledge_graph import KnowledgeEdge, KnowledgeNode

DependencyState = Literal["VALID", "DEGRADED", "INVALIDATED", "UNRESOLVED"]


@dataclass(frozen=True)
class DependencyAssessment:
    hypothesis_id: str
    context_key: str
    state: DependencyState
    original_confidence: Decimal
    effective_confidence: Decimal
    blocking_dependencies: tuple[str, ...]
    degraded_dependencies: tuple[str, ...]
    reason: str


def _clamp01(value: Decimal) -> Decimal:
    return max(Decimal("0"), min(Decimal("1"), Decimal(value)))


def assess_dependency_chain(
    target: KnowledgeNode,
    *,
    nodes: Mapping[tuple[str, str], KnowledgeNode],
    edges: Sequence[KnowledgeEdge],
    contested_multiplier: Decimal = Decimal("0.40"),
    unresolved_multiplier: Decimal = Decimal("0.20"),
    min_effective_confidence: Decimal = Decimal("0.35"),
) -> DependencyAssessment:
    """Propagate prerequisite knowledge failures into a downstream claim.

    Only DEPENDS_ON edges targeting the claim are considered hard prerequisites. A REFUTED
    prerequisite invalidates the target immediately. CONTESTED/UNRESOLVED prerequisites can
    only reduce confidence; they can never increase the target's original confidence.
    """
    relevant = [
        e
        for e in edges
        if e.relation == "DEPENDS_ON"
        and e.target_hypothesis_id == target.hypothesis_id
        and e.context_key == target.context_key
    ]

    if not relevant:
        return DependencyAssessment(
            target.hypothesis_id,
            target.context_key,
            "VALID",
            Decimal(target.confidence),
            Decimal(target.confidence),
            (),
            (),
            "claim has no registered hard knowledge dependencies",
        )

    blocking: list[str] = []
    degraded: list[str] = []
    effective = _clamp01(Decimal(target.confidence))

    for edge in relevant:
        dep = nodes.get((edge.source_hypothesis_id, target.context_key))
        if dep is None:
            blocking.append(edge.source_hypothesis_id)
            continue

        edge_weight = _clamp01(Decimal(edge.confidence))
        if dep.state == "REFUTED":
            blocking.append(dep.hypothesis_id)
            continue
        if dep.state == "CONTESTED":
            degraded.append(dep.hypothesis_id)
            penalty = Decimal("1") - edge_weight * (Decimal("1") - Decimal(contested_multiplier))
            effective *= _clamp01(penalty)
        elif dep.state == "UNRESOLVED":
            degraded.append(dep.hypothesis_id)
            penalty = Decimal("1") - edge_weight * (Decimal("1") - Decimal(unresolved_multiplier))
            effective *= _clamp01(penalty)
        else:
            # Even a supported prerequisite cannot boost a downstream claim above its own evidence.
            effective = min(effective, _clamp01(Decimal(dep.confidence)))

    if blocking:
        return DependencyAssessment(
            target.hypothesis_id,
            target.context_key,
            "INVALIDATED",
            Decimal(target.confidence),
            Decimal("0"),
            tuple(sorted(set(blocking))),
            tuple(sorted(set(degraded))),
            "one or more required knowledge dependencies are refuted or missing",
        )

    effective = _clamp01(effective)
    if effective < Decimal(min_effective_confidence):
        state: DependencyState = "UNRESOLVED"
        reason = "dependency degradation pushed effective confidence below the decision floor"
    elif degraded:
        state = "DEGRADED"
        reason = "one or more required knowledge dependencies are contested or unresolved"
    else:
        state = "VALID"
        reason = "all registered hard dependencies remain supported"

    return DependencyAssessment(
        target.hypothesis_id,
        target.context_key,
        state,
        Decimal(target.confidence),
        effective,
        (),
        tuple(sorted(set(degraded))),
        reason,
    )
