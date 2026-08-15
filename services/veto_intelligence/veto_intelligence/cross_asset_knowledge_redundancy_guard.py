from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal, Sequence

from .cross_asset_knowledge_criticality import KnowledgeCriticalityAssessment
from .cross_asset_research_knowledge_graph import KnowledgeEdge, KnowledgeNode

RedundancyState = Literal["RESILIENT", "THIN", "SINGLE_POINT", "INSUFFICIENT"]


@dataclass(frozen=True)
class IndependentSupportPath:
    hypothesis_id: str
    source_group: str
    confidence: Decimal
    context_key: str


@dataclass(frozen=True)
class KnowledgeRedundancyAssessment:
    hypothesis_id: str
    state: RedundancyState
    independent_support_groups: int
    strongest_support_confidence: Decimal
    research_cap_multiplier: Decimal
    requires_alternative_path: bool
    reason: str


def assess_knowledge_redundancy(
    criticality: KnowledgeCriticalityAssessment,
    node: KnowledgeNode,
    support_paths: Sequence[IndependentSupportPath],
) -> KnowledgeRedundancyAssessment:
    """Require independent support diversity for high-blast-radius knowledge claims."""
    if node.hypothesis_id != criticality.hypothesis_id or node.context_key != criticality.context_key:
        return KnowledgeRedundancyAssessment(node.hypothesis_id, "INSUFFICIENT", 0, Decimal("0"), Decimal("0"), True, "criticality/node mismatch")

    matching = [
        p for p in support_paths
        if p.hypothesis_id == node.hypothesis_id and p.context_key == node.context_key and p.source_group
    ]
    groups: dict[str, Decimal] = {}
    for p in matching:
        conf = max(Decimal("0"), min(Decimal("1"), Decimal(p.confidence)))
        groups[p.source_group] = max(groups.get(p.source_group, Decimal("0")), conf)

    n = len(groups)
    strongest = max(groups.values(), default=Decimal("0"))
    required = 3 if criticality.state == "SYSTEMIC" else 2 if criticality.state == "HIGH" else 1

    if n == 0:
        return KnowledgeRedundancyAssessment(node.hypothesis_id, "INSUFFICIENT", 0, strongest, Decimal("0"), True, "no independent support path registered")
    if n < required:
        if criticality.state in {"SYSTEMIC", "HIGH"}:
            return KnowledgeRedundancyAssessment(node.hypothesis_id, "SINGLE_POINT", n, strongest, Decimal("0"), True, f"{criticality.state} claim requires {required} independent support groups; found {n}")
        return KnowledgeRedundancyAssessment(node.hypothesis_id, "THIN", n, strongest, Decimal("0.25"), False, "support diversity is thin")

    sorted_conf = sorted(groups.values(), reverse=True)
    weakest_required = sorted_conf[required - 1]
    if weakest_required < Decimal("0.70"):
        return KnowledgeRedundancyAssessment(node.hypothesis_id, "THIN", n, strongest, Decimal("0.10"), True, "independent support exists but secondary path confidence is weak")

    return KnowledgeRedundancyAssessment(node.hypothesis_id, "RESILIENT", n, strongest, Decimal("1"), False, "independent support diversity satisfies criticality requirements")
