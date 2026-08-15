from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal, Sequence

KnowledgeState = Literal["SUPPORTED", "REFUTED", "CONTESTED", "UNRESOLVED"]
EvidenceDirection = Literal["SUPPORT", "REFUTE"]


@dataclass(frozen=True)
class KnowledgeEvidence:
    evidence_id: str
    hypothesis_id: str
    experiment_id: str
    context_key: str
    direction: EvidenceDirection
    posterior_strength: Decimal
    effect_bps: Decimal
    independent_periods: int
    provenance_hash: str


@dataclass(frozen=True)
class KnowledgeNode:
    hypothesis_id: str
    context_key: str
    state: KnowledgeState
    support_weight: Decimal
    refute_weight: Decimal
    confidence: Decimal
    supporting_evidence_ids: tuple[str, ...]
    refuting_evidence_ids: tuple[str, ...]
    unresolved_reason: str | None


def _clamp01(value: Decimal) -> Decimal:
    return max(Decimal("0"), min(Decimal("1"), Decimal(value)))


def _weight(e: KnowledgeEvidence) -> Decimal:
    posterior = _clamp01(Decimal(e.posterior_strength))
    effect = _clamp01(abs(Decimal(e.effect_bps)) / Decimal("5"))
    periods = _clamp01(Decimal(e.independent_periods) / Decimal("5"))
    return posterior * (Decimal("0.55") + Decimal("0.30") * effect + Decimal("0.15") * periods)


def build_knowledge_node(
    hypothesis_id: str,
    context_key: str,
    evidence: Sequence[KnowledgeEvidence],
    *,
    min_total_weight: Decimal = Decimal("0.80"),
    dominance_ratio: Decimal = Decimal("1.50"),
) -> KnowledgeNode:
    """Aggregate provenance-backed experiment outcomes into one contextual knowledge claim.

    Evidence from another hypothesis/context is rejected. Duplicate evidence/provenance fails
    closed because re-counting the same dataset would manufacture certainty.
    """
    matching = [e for e in evidence if e.hypothesis_id == hypothesis_id and e.context_key == context_key]
    ids = [e.evidence_id for e in matching]
    prov = [e.provenance_hash for e in matching]
    if len(ids) != len(set(ids)) or len(prov) != len(set(prov)):
        return KnowledgeNode(hypothesis_id, context_key, "UNRESOLVED", Decimal("0"), Decimal("0"), Decimal("0"), (), (), "duplicate evidence or provenance detected")

    support = sum((_weight(e) for e in matching if e.direction == "SUPPORT"), Decimal("0"))
    refute = sum((_weight(e) for e in matching if e.direction == "REFUTE"), Decimal("0"))
    total = support + refute
    support_ids = tuple(sorted(e.evidence_id for e in matching if e.direction == "SUPPORT"))
    refute_ids = tuple(sorted(e.evidence_id for e in matching if e.direction == "REFUTE"))

    if total < Decimal(min_total_weight):
        return KnowledgeNode(hypothesis_id, context_key, "UNRESOLVED", support, refute, _clamp01(total), support_ids, refute_ids, "insufficient independent evidence weight")

    small = min(support, refute)
    large = max(support, refute)
    if small > 0 and large / small < Decimal(dominance_ratio):
        confidence = _clamp01(large / total)
        return KnowledgeNode(hypothesis_id, context_key, "CONTESTED", support, refute, confidence, support_ids, refute_ids, "supporting and refuting evidence remain too close")

    if support > refute:
        state: KnowledgeState = "SUPPORTED"
        confidence = _clamp01((support - refute) / total)
    elif refute > support:
        state = "REFUTED"
        confidence = _clamp01((refute - support) / total)
    else:
        state = "CONTESTED"
        confidence = Decimal("0")

    return KnowledgeNode(hypothesis_id, context_key, state, support, refute, confidence, support_ids, refute_ids, None if state != "CONTESTED" else "evidence is exactly balanced")


@dataclass(frozen=True)
class KnowledgeEdge:
    source_hypothesis_id: str
    target_hypothesis_id: str
    relation: Literal["SUPPORTS", "CONTRADICTS", "DEPENDS_ON", "REFINES"]
    confidence: Decimal
    context_key: str


def validate_knowledge_edges(edges: Sequence[KnowledgeEdge]) -> tuple[KnowledgeEdge, ...]:
    seen: set[tuple[str, str, str, str]] = set()
    out: list[KnowledgeEdge] = []
    for edge in edges:
        if edge.source_hypothesis_id == edge.target_hypothesis_id:
            continue
        key = (edge.source_hypothesis_id, edge.target_hypothesis_id, edge.relation, edge.context_key)
        if key in seen:
            continue
        seen.add(key)
        out.append(KnowledgeEdge(edge.source_hypothesis_id, edge.target_hypothesis_id, edge.relation, _clamp01(Decimal(edge.confidence)), edge.context_key))
    return tuple(out)
