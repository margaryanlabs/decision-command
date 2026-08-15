from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal, Sequence

PlannerState = Literal["PLANNED", "DEFER", "BLOCKED"]


@dataclass(frozen=True)
class ResearchUncertaintyNode:
    question_id: str
    uncertainty_mass: Decimal
    decision_impact: Decimal
    expected_information_gain: Decimal
    estimated_risk_cost: Decimal
    expected_episodes: int
    expected_hours: Decimal
    novelty: Decimal
    prerequisite_ready: bool = True


@dataclass(frozen=True)
class PlannedResearchQuestion:
    question_id: str
    state: PlannerState
    priority_score: Decimal
    proposed_risk_multiplier: Decimal
    reason: str


@dataclass(frozen=True)
class ResearchQuestionPlan:
    questions: tuple[PlannedResearchQuestion, ...]
    used_risk_budget: Decimal
    remaining_risk_budget: Decimal


def _clamp01(value: Decimal) -> Decimal:
    return max(Decimal("0"), min(Decimal("1"), Decimal(value)))


def _priority(node: ResearchUncertaintyNode) -> Decimal:
    uncertainty = _clamp01(Decimal(node.uncertainty_mass))
    impact = _clamp01(Decimal(node.decision_impact))
    info = max(Decimal("0"), Decimal(node.expected_information_gain))
    novelty = _clamp01(Decimal(node.novelty))
    risk = max(Decimal("0.001"), Decimal(node.estimated_risk_cost))
    episodes = max(1, int(node.expected_episodes))
    hours = max(Decimal("1"), Decimal(node.expected_hours))

    value = uncertainty * impact * info * (Decimal("0.5") + Decimal("0.5") * novelty)
    cost = risk * Decimal(episodes).sqrt() * hours.sqrt()
    return value / max(cost, Decimal("0.0001"))


def plan_research_questions(
    nodes: Sequence[ResearchUncertaintyNode],
    *,
    global_research_risk_budget: Decimal = Decimal("0.10"),
    max_question_risk: Decimal = Decimal("0.025"),
    min_priority_score: Decimal = Decimal("0.05"),
    max_questions: int = 5,
) -> ResearchQuestionPlan:
    """Select a small, high-value set of research questions under a strict SHADOW budget.

    This planner does not create live trading permission. It only proposes bounded SHADOW
    research questions. Missing prerequisites fail closed, duplicate question IDs are blocked,
    and no question may exceed the global or per-question research budget.
    """
    budget = max(Decimal("0"), Decimal(global_research_risk_budget))
    per_question = max(Decimal("0"), Decimal(max_question_risk))
    id_counts: dict[str, int] = {}
    for node in nodes:
        id_counts[node.question_id] = id_counts.get(node.question_id, 0) + 1

    blocked: list[PlannedResearchQuestion] = []
    candidates: list[tuple[Decimal, ResearchUncertaintyNode]] = []
    for node in nodes:
        if id_counts[node.question_id] > 1:
            blocked.append(PlannedResearchQuestion(node.question_id, "BLOCKED", Decimal("0"), Decimal("0"), "duplicate question_id"))
            continue
        if not node.prerequisite_ready:
            blocked.append(PlannedResearchQuestion(node.question_id, "BLOCKED", Decimal("0"), Decimal("0"), "research prerequisite is not ready"))
            continue
        score = _priority(node)
        if score < Decimal(min_priority_score):
            blocked.append(PlannedResearchQuestion(node.question_id, "DEFER", score, Decimal("0"), "priority is below the active research floor"))
            continue
        candidates.append((score, node))

    candidates.sort(key=lambda x: (-x[0], x[1].question_id))
    remaining = budget
    planned: list[PlannedResearchQuestion] = []
    for score, node in candidates[: max(0, int(max_questions))]:
        if remaining <= 0:
            planned.append(PlannedResearchQuestion(node.question_id, "DEFER", score, Decimal("0"), "global research-risk budget is exhausted"))
            continue
        # More informative questions can use more of the small per-question research cap,
        # but never more than the node's own estimated risk need.
        scaled = min(Decimal("1"), max(Decimal("0.25"), score / Decimal("0.25")))
        requested = min(per_question, max(Decimal("0"), Decimal(node.estimated_risk_cost)), per_question * scaled)
        allocated = min(requested, remaining)
        if allocated <= 0:
            planned.append(PlannedResearchQuestion(node.question_id, "DEFER", score, Decimal("0"), "no research risk remains"))
            continue
        remaining -= allocated
        planned.append(PlannedResearchQuestion(node.question_id, "PLANNED", score, allocated, "selected for bounded SHADOW research by uncertainty impact and information efficiency"))

    return ResearchQuestionPlan(
        tuple(sorted(blocked + planned, key=lambda x: x.question_id)),
        budget - remaining,
        remaining,
    )
