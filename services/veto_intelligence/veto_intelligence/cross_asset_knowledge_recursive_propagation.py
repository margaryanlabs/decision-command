from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Mapping, Sequence

from .cross_asset_knowledge_dependency_invalidation import DependencyAssessment, assess_dependency_chain
from .cross_asset_research_knowledge_graph import KnowledgeEdge, KnowledgeNode


@dataclass(frozen=True)
class KnowledgePropagationResult:
    context_key: str
    assessments: tuple[DependencyAssessment, ...]
    invalidated_hypotheses: tuple[str, ...]
    degraded_hypotheses: tuple[str, ...]
    cycles_detected: tuple[tuple[str, ...], ...]


def _dependency_graph(edges: Sequence[KnowledgeEdge], context_key: str) -> dict[str, set[str]]:
    graph: dict[str, set[str]] = {}
    for edge in edges:
        if edge.relation != "DEPENDS_ON" or edge.context_key != context_key:
            continue
        graph.setdefault(edge.source_hypothesis_id, set()).add(edge.target_hypothesis_id)
        graph.setdefault(edge.target_hypothesis_id, set())
    return graph


def _find_cycles(graph: Mapping[str, set[str]]) -> tuple[tuple[str, ...], ...]:
    cycles: set[tuple[str, ...]] = set()
    visiting: list[str] = []
    state: dict[str, int] = {}

    def dfs(node: str) -> None:
        state[node] = 1
        visiting.append(node)
        for nxt in sorted(graph.get(node, set())):
            if state.get(nxt, 0) == 0:
                dfs(nxt)
            elif state.get(nxt) == 1:
                try:
                    idx = visiting.index(nxt)
                except ValueError:
                    continue
                cycle = tuple(visiting[idx:] + [nxt])
                cycles.add(cycle)
        visiting.pop()
        state[node] = 2

    for node in sorted(graph):
        if state.get(node, 0) == 0:
            dfs(node)
    return tuple(sorted(cycles))


def propagate_knowledge_dependencies(
    nodes: Sequence[KnowledgeNode],
    edges: Sequence[KnowledgeEdge],
    *,
    context_key: str,
    max_iterations: int = 64,
) -> KnowledgePropagationResult:
    """Propagate dependency failures through the full contextual knowledge DAG.

    Cycles fail closed: every hypothesis participating in a detected cycle is invalidated,
    because circular support cannot be used as independent justification for trading.
    """
    node_map = {(n.hypothesis_id, n.context_key): n for n in nodes if n.context_key == context_key}
    graph = _dependency_graph(edges, context_key)
    cycles = _find_cycles(graph)
    cycle_nodes = {item for cycle in cycles for item in cycle}

    # Mutable effective nodes used only inside propagation. Original evidence weights are never changed.
    effective: dict[tuple[str, str], KnowledgeNode] = dict(node_map)
    assessments: dict[str, DependencyAssessment] = {}

    for hypothesis_id in cycle_nodes:
        original = effective.get((hypothesis_id, context_key))
        if original is None:
            continue
        assessments[hypothesis_id] = DependencyAssessment(
            hypothesis_id,
            context_key,
            "INVALIDATED",
            Decimal(original.confidence),
            Decimal("0"),
            tuple(sorted(cycle_nodes)),
            (),
            "circular knowledge dependency detected; circular support is not admissible",
        )
        effective[(hypothesis_id, context_key)] = KnowledgeNode(
            original.hypothesis_id,
            original.context_key,
            "REFUTED",
            original.support_weight,
            original.refute_weight,
            Decimal("0"),
            original.supporting_evidence_ids,
            original.refuting_evidence_ids,
            "invalidated by circular dependency",
        )

    for _ in range(max_iterations):
        changed = False
        for key, original in sorted(node_map.items()):
            hypothesis_id, _ctx = key
            if hypothesis_id in cycle_nodes:
                continue
            current = effective[key]
            assessment = assess_dependency_chain(current, nodes=effective, edges=edges)
            previous = assessments.get(hypothesis_id)
            assessments[hypothesis_id] = assessment

            if assessment.state == "INVALIDATED":
                replacement_state = "REFUTED"
                replacement_confidence = Decimal("0")
            elif assessment.state in {"DEGRADED", "UNRESOLVED"}:
                replacement_state = "UNRESOLVED"
                replacement_confidence = Decimal(assessment.effective_confidence)
            else:
                replacement_state = original.state
                replacement_confidence = min(Decimal(original.confidence), Decimal(assessment.effective_confidence))

            replacement = KnowledgeNode(
                original.hypothesis_id,
                original.context_key,
                replacement_state,
                original.support_weight,
                original.refute_weight,
                replacement_confidence,
                original.supporting_evidence_ids,
                original.refuting_evidence_ids,
                original.unresolved_reason,
            )
            if replacement != current:
                effective[key] = replacement
                changed = True
            elif previous != assessment:
                changed = True
        if not changed:
            break

    ordered = tuple(assessments[k] for k in sorted(assessments))
    invalidated = tuple(sorted(a.hypothesis_id for a in ordered if a.state == "INVALIDATED"))
    degraded = tuple(sorted(a.hypothesis_id for a in ordered if a.state in {"DEGRADED", "UNRESOLVED"}))
    return KnowledgePropagationResult(context_key, ordered, invalidated, degraded, cycles)
