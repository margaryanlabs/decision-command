from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal, Sequence

from .cross_asset_knowledge_dependency_invalidation import DependencyAssessment

KnowledgeStrategyAction = Literal["ALLOW", "REDUCE", "NO_TRADE"]


@dataclass(frozen=True)
class StrategyKnowledgeRequirement:
    strategy_id: str
    hypothesis_id: str
    context_key: str
    hard_requirement: bool = True


@dataclass(frozen=True)
class KnowledgeStrategyDecision:
    strategy_id: str
    action: KnowledgeStrategyAction
    size_multiplier: Decimal
    blocking_hypotheses: tuple[str, ...]
    degraded_hypotheses: tuple[str, ...]
    reason: str


def apply_knowledge_strategy_gate(
    strategy_id: str,
    requirements: Sequence[StrategyKnowledgeRequirement],
    assessments: Sequence[DependencyAssessment],
    *,
    upstream_cap: Decimal = Decimal("1"),
    degraded_cap: Decimal = Decimal("0.25"),
) -> KnowledgeStrategyDecision:
    """Fail closed when a strategy relies on invalidated knowledge.

    The gate can only preserve or reduce upstream allocation. Hard INVALIDATED/UNRESOLVED
    requirements block trading. DEGRADED requirements allow only a reduced SHADOW-sized path.
    """
    cap = max(Decimal("0"), min(Decimal("1"), Decimal(upstream_cap)))
    reqs = [r for r in requirements if r.strategy_id == strategy_id]
    if not reqs:
        return KnowledgeStrategyDecision(strategy_id, "NO_TRADE", Decimal("0"), (), (), "strategy has no registered knowledge requirements")

    by_key = {(a.hypothesis_id, a.context_key): a for a in assessments}
    blocking: list[str] = []
    degraded: list[str] = []

    for req in reqs:
        assessment = by_key.get((req.hypothesis_id, req.context_key))
        if assessment is None:
            if req.hard_requirement:
                blocking.append(req.hypothesis_id)
            else:
                degraded.append(req.hypothesis_id)
            continue

        if assessment.state in {"INVALIDATED", "UNRESOLVED"}:
            if req.hard_requirement:
                blocking.append(req.hypothesis_id)
            else:
                degraded.append(req.hypothesis_id)
        elif assessment.state == "DEGRADED":
            degraded.append(req.hypothesis_id)

    if blocking:
        return KnowledgeStrategyDecision(
            strategy_id,
            "NO_TRADE",
            Decimal("0"),
            tuple(sorted(set(blocking))),
            tuple(sorted(set(degraded))),
            "one or more hard strategy knowledge prerequisites are invalidated, unresolved, or missing",
        )

    if degraded:
        return KnowledgeStrategyDecision(
            strategy_id,
            "REDUCE",
            min(cap, max(Decimal("0"), Decimal(degraded_cap))),
            (),
            tuple(sorted(set(degraded))),
            "strategy knowledge chain is degraded; only reduced SHADOW exploration is permitted",
        )

    return KnowledgeStrategyDecision(
        strategy_id,
        "ALLOW",
        cap,
        (),
        (),
        "all registered strategy knowledge prerequisites remain valid",
    )
