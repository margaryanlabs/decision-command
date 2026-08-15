from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal, Sequence

ActionKind = Literal["ADD_PROVIDER", "ADD_INDEPENDENT_HYPOTHESIS", "ADD_ALTERNATE_PATH", "SPLIT_STRATEGY_DEPENDENCY"]
PlanState = Literal["READY", "PARTIAL", "INSUFFICIENT"]


@dataclass(frozen=True)
class ResilienceCandidate:
    action_id: str
    kind: ActionKind
    target_root_id: str
    expected_strategy_loss_reduction: Decimal
    expected_risk_weight_loss_reduction: Decimal
    research_risk_cost: Decimal
    implementation_cost: Decimal
    independence_score: Decimal
    prerequisite_ready: bool


@dataclass(frozen=True)
class ResiliencePlanItem:
    action_id: str
    kind: ActionKind
    target_root_id: str
    utility_score: Decimal
    expected_strategy_loss_reduction: Decimal
    expected_risk_weight_loss_reduction: Decimal
    research_risk_cost: Decimal
    implementation_cost: Decimal
    independence_score: Decimal


@dataclass(frozen=True)
class ResilienceRedesignPlan:
    state: PlanState
    selected: tuple[ResiliencePlanItem, ...]
    expected_total_strategy_loss_reduction: Decimal
    expected_total_risk_weight_loss_reduction: Decimal
    total_research_risk_cost: Decimal
    reason: str


def _clamp01(x: Decimal) -> Decimal:
    return max(Decimal("0"), min(Decimal("1"), Decimal(x)))


def plan_resilience_redesign(
    candidates: Sequence[ResilienceCandidate],
    *,
    max_research_risk: Decimal = Decimal("0.05"),
    max_actions: int = 4,
    target_risk_weight_loss_reduction: Decimal = Decimal("0.30"),
) -> ResilienceRedesignPlan:
    """Pick the smallest high-independence redesign set under a bounded research-risk budget.

    Candidates that are not implementation-ready or that add low-independence evidence are rejected.
    Duplicate action ids fail closed rather than allowing double-counted resilience gains.
    """
    ids = [c.action_id for c in candidates]
    if len(ids) != len(set(ids)):
        return ResilienceRedesignPlan("INSUFFICIENT", (), Decimal("0"), Decimal("0"), Decimal("0"), "duplicate resilience action ids")

    eligible: list[tuple[Decimal, ResilienceCandidate]] = []
    for c in candidates:
        if not c.prerequisite_ready:
            continue
        independence = _clamp01(c.independence_score)
        if independence < Decimal("0.60"):
            continue
        strategy_gain = _clamp01(c.expected_strategy_loss_reduction)
        risk_gain = _clamp01(c.expected_risk_weight_loss_reduction)
        research_cost = max(Decimal("0"), Decimal(c.research_risk_cost))
        implementation_cost = max(Decimal("0"), Decimal(c.implementation_cost))
        if research_cost <= 0:
            continue
        denominator = research_cost + Decimal("0.25") * implementation_cost + Decimal("0.005")
        utility = independence * (Decimal("0.35") * strategy_gain + Decimal("0.65") * risk_gain) / denominator
        eligible.append((utility, c))

    eligible.sort(key=lambda x: (x[0], x[1].expected_risk_weight_loss_reduction), reverse=True)
    selected: list[ResiliencePlanItem] = []
    total_risk = Decimal("0")
    total_strategy_gain = Decimal("0")
    total_risk_gain = Decimal("0")

    for utility, c in eligible:
        if len(selected) >= max_actions:
            break
        cost = Decimal(c.research_risk_cost)
        if total_risk + cost > Decimal(max_research_risk):
            continue
        selected.append(
            ResiliencePlanItem(
                action_id=c.action_id,
                kind=c.kind,
                target_root_id=c.target_root_id,
                utility_score=utility,
                expected_strategy_loss_reduction=_clamp01(c.expected_strategy_loss_reduction),
                expected_risk_weight_loss_reduction=_clamp01(c.expected_risk_weight_loss_reduction),
                research_risk_cost=cost,
                implementation_cost=max(Decimal("0"), Decimal(c.implementation_cost)),
                independence_score=_clamp01(c.independence_score),
            )
        )
        total_risk += cost
        # Conservative portfolio aggregation: diminishing marginal gain.
        total_strategy_gain = Decimal("1") - (Decimal("1") - total_strategy_gain) * (Decimal("1") - _clamp01(c.expected_strategy_loss_reduction))
        total_risk_gain = Decimal("1") - (Decimal("1") - total_risk_gain) * (Decimal("1") - _clamp01(c.expected_risk_weight_loss_reduction))
        if total_risk_gain >= Decimal(target_risk_weight_loss_reduction):
            break

    if not selected:
        return ResilienceRedesignPlan("INSUFFICIENT", (), Decimal("0"), Decimal("0"), Decimal("0"), "no independent bounded redesign candidate is ready")

    state: PlanState = "READY" if total_risk_gain >= Decimal(target_risk_weight_loss_reduction) else "PARTIAL"
    return ResilienceRedesignPlan(
        state,
        tuple(selected),
        total_strategy_gain,
        total_risk_gain,
        total_risk,
        "targeted resilience redesign found" if state == "READY" else "partial redesign only; more independent resilience paths required",
    )
