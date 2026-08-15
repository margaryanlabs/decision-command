from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal, Sequence

DesignState = Literal["DESIGNED", "BLOCKED"]


@dataclass(frozen=True)
class ResearchQuestion:
    question_id: str
    hypothesis: str
    control_policy_id: str
    treatment_policy_id: str
    symbol: str
    regime: str
    entry_family: str
    execution_family: str
    planned_risk_multiplier: Decimal
    expected_episodes: int
    expected_information_gain: Decimal


@dataclass(frozen=True)
class ResearchExperimentSpec:
    question_id: str
    state: DesignState
    hypothesis: str
    control_policy_id: str
    treatment_policy_id: str
    required_episodes: int
    scheduled_looks: tuple[int, ...]
    max_risk_multiplier: Decimal
    risk_fingerprint: str
    min_material_edge_bps: Decimal
    futility_probability_floor: Decimal
    harm_downside_bps: Decimal
    reason: str


def _make_looks(required: int) -> tuple[int, ...]:
    required = max(30, int(required))
    first = max(20, required // 3)
    second = max(first + 10, (2 * required) // 3)
    if second >= required:
        return (first, required)
    return (first, second, required)


def design_research_experiments(
    questions: Sequence[ResearchQuestion],
    *,
    max_risk_multiplier: Decimal = Decimal("0.025"),
    min_material_edge_bps: Decimal = Decimal("1.0"),
) -> tuple[ResearchExperimentSpec, ...]:
    """Convert planned research questions into preregisterable bounded SHADOW experiments."""
    ids: dict[str, int] = {}
    for q in questions:
        ids[q.question_id] = ids.get(q.question_id, 0) + 1

    specs: list[ResearchExperimentSpec] = []
    for q in questions:
        fingerprint = f"{q.symbol}|{q.regime}|{q.entry_family}|{q.execution_family}"
        if ids[q.question_id] > 1:
            specs.append(ResearchExperimentSpec(q.question_id, "BLOCKED", q.hypothesis, q.control_policy_id, q.treatment_policy_id, 0, tuple(), Decimal("0"), fingerprint, Decimal(min_material_edge_bps), Decimal("0.10"), Decimal("8"), "duplicate question_id"))
            continue
        if not q.hypothesis.strip() or not q.control_policy_id or not q.treatment_policy_id or q.control_policy_id == q.treatment_policy_id:
            specs.append(ResearchExperimentSpec(q.question_id, "BLOCKED", q.hypothesis, q.control_policy_id, q.treatment_policy_id, 0, tuple(), Decimal("0"), fingerprint, Decimal(min_material_edge_bps), Decimal("0.10"), Decimal("8"), "invalid control/treatment or empty hypothesis"))
            continue
        if not q.symbol or not q.regime or not q.entry_family or not q.execution_family:
            specs.append(ResearchExperimentSpec(q.question_id, "BLOCKED", q.hypothesis, q.control_policy_id, q.treatment_policy_id, 0, tuple(), Decimal("0"), fingerprint, Decimal(min_material_edge_bps), Decimal("0.10"), Decimal("8"), "incomplete risk fingerprint"))
            continue

        required = max(30, int(q.expected_episodes))
        # Higher expected information gain may justify fewer episodes, but never below 30.
        info = max(Decimal("0.05"), min(Decimal("1"), Decimal(q.expected_information_gain)))
        adjusted = max(30, int(Decimal(required) * (Decimal("1.15") - Decimal("0.30") * info)))
        risk = min(max(Decimal("0"), Decimal(q.planned_risk_multiplier)), Decimal(max_risk_multiplier))
        if risk <= 0:
            specs.append(ResearchExperimentSpec(q.question_id, "BLOCKED", q.hypothesis, q.control_policy_id, q.treatment_policy_id, 0, tuple(), Decimal("0"), fingerprint, Decimal(min_material_edge_bps), Decimal("0.10"), Decimal("8"), "question has no bounded SHADOW risk allowance"))
            continue

        specs.append(
            ResearchExperimentSpec(
                q.question_id,
                "DESIGNED",
                q.hypothesis.strip(),
                q.control_policy_id,
                q.treatment_policy_id,
                adjusted,
                _make_looks(adjusted),
                risk,
                fingerprint,
                Decimal(min_material_edge_bps),
                Decimal("0.10"),
                Decimal("8"),
                "bounded preregisterable SHADOW experiment generated from a ranked research question",
            )
        )
    return tuple(specs)
