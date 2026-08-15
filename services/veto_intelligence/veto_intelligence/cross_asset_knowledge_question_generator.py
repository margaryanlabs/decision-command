from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal, Sequence

from .cross_asset_research_knowledge_graph import KnowledgeNode

QuestionReason = Literal["CONTESTED", "UNRESOLVED", "CONTEXT_DRIFT", "TRANSFER_GAP"]


@dataclass(frozen=True)
class GeneratedKnowledgeQuestion:
    question_id: str
    hypothesis_id: str
    context_key: str
    reason: QuestionReason
    uncertainty_mass: Decimal
    decision_impact: Decimal
    priority_score: Decimal
    rationale: str


def generate_questions_from_knowledge(
    nodes: Sequence[KnowledgeNode],
    *,
    decision_impact_by_hypothesis: dict[str, Decimal],
    context_drift: set[tuple[str, str]] | None = None,
    transfer_gaps: set[tuple[str, str]] | None = None,
) -> tuple[GeneratedKnowledgeQuestion, ...]:
    context_drift = context_drift or set()
    transfer_gaps = transfer_gaps or set()
    out: list[GeneratedKnowledgeQuestion] = []
    seen: set[str] = set()

    for node in nodes:
        reason: QuestionReason | None = None
        uncertainty = Decimal("0")
        rationale = ""
        key = (node.hypothesis_id, node.context_key)

        if node.state == "CONTESTED":
            reason = "CONTESTED"
            uncertainty = max(Decimal("0.60"), Decimal("1") - Decimal(node.confidence))
            rationale = "supporting and refuting evidence remain in conflict"
        elif node.state == "UNRESOLVED":
            reason = "UNRESOLVED"
            uncertainty = Decimal("1")
            rationale = node.unresolved_reason or "knowledge node lacks decisive evidence"
        elif key in context_drift:
            reason = "CONTEXT_DRIFT"
            uncertainty = max(Decimal("0.50"), Decimal("1") - Decimal(node.confidence))
            rationale = "previous claim may not survive current context drift"
        elif key in transfer_gaps:
            reason = "TRANSFER_GAP"
            uncertainty = max(Decimal("0.45"), Decimal("1") - Decimal(node.confidence))
            rationale = "claim is proven locally but transferability remains unverified"

        if reason is None:
            continue

        impact = max(Decimal("0"), min(Decimal("1"), Decimal(decision_impact_by_hypothesis.get(node.hypothesis_id, Decimal("0")))))
        priority = uncertainty * impact
        qid = f"kg:{node.hypothesis_id}:{node.context_key}:{reason}"
        if qid in seen:
            continue
        seen.add(qid)
        out.append(GeneratedKnowledgeQuestion(qid, node.hypothesis_id, node.context_key, reason, uncertainty, impact, priority, rationale))

    return tuple(sorted(out, key=lambda q: (-q.priority_score, q.question_id)))
