from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal, Sequence

RebalanceStatus = Literal["ACTIVE", "WATCH", "CONFIRM_ONLY", "HARM", "FUTILITY", "LOCKED", "INVALID"]


@dataclass(frozen=True)
class ResearchRebalanceRequest:
    experiment_id: str
    previous_multiplier: Decimal
    target_multiplier: Decimal
    quality_score: Decimal
    status: RebalanceStatus = "ACTIVE"


@dataclass(frozen=True)
class ResearchRebalanceDecision:
    experiment_id: str
    previous_multiplier: Decimal
    target_multiplier: Decimal
    final_multiplier: Decimal
    increase_applied: Decimal
    decrease_applied: Decimal
    reason: str


@dataclass(frozen=True)
class ResearchRebalancePlan:
    global_budget: Decimal
    max_increase_turnover: Decimal
    increase_turnover_used: Decimal
    final_total_multiplier: Decimal
    decisions: tuple[ResearchRebalanceDecision, ...]


def rebalance_research_capital(
    requests: Sequence[ResearchRebalanceRequest],
    *,
    global_budget: Decimal = Decimal("0.15"),
    max_increase_turnover: Decimal = Decimal("0.05"),
) -> ResearchRebalancePlan:
    """Move a research portfolio toward fresh targets without unsafe allocation churn.

    Reductions are immediate and are never turnover-limited, because safety must be able to
    reclaim risk at once. Increases compete by quality and share a bounded turnover budget.
    """
    budget = max(Decimal("0"), Decimal(global_budget))
    turnover_budget = max(Decimal("0"), Decimal(max_increase_turnover))
    hard_zero = {"HARM", "FUTILITY", "LOCKED", "INVALID"}

    ids = [x.experiment_id for x in requests]
    if len(ids) != len(set(ids)):
        raise ValueError("duplicate experiment_id in research rebalance cycle")

    base: dict[str, Decimal] = {}
    target: dict[str, Decimal] = {}
    quality: dict[str, Decimal] = {}
    status: dict[str, str] = {}
    previous: dict[str, Decimal] = {}

    for request in requests:
        prev = max(Decimal("0"), Decimal(request.previous_multiplier))
        tgt = max(Decimal("0"), Decimal(request.target_multiplier))
        if request.status in hard_zero:
            tgt = Decimal("0")
        previous[request.experiment_id] = prev
        target[request.experiment_id] = tgt
        quality[request.experiment_id] = max(Decimal("0"), min(Decimal("1"), Decimal(request.quality_score)))
        status[request.experiment_id] = request.status
        base[request.experiment_id] = min(prev, tgt)

    # Immediate safety reductions may bring the portfolio under both target and global budget.
    current_total = sum(base.values(), Decimal("0"))
    if current_total > budget:
        for experiment_id in sorted(base, key=lambda x: (quality[x], x)):
            if current_total <= budget:
                break
            reducible = base[experiment_id]
            reduction = min(reducible, current_total - budget)
            base[experiment_id] -= reduction
            current_total -= reduction

    remaining_global = max(Decimal("0"), budget - current_total)
    remaining_turnover = turnover_budget
    final = dict(base)

    candidates = sorted(
        (x for x in requests if target[x.experiment_id] > final[x.experiment_id]),
        key=lambda x: (-quality[x.experiment_id], x.experiment_id),
    )
    for request in candidates:
        experiment_id = request.experiment_id
        needed = target[experiment_id] - final[experiment_id]
        increase = min(needed, remaining_global, remaining_turnover)
        final[experiment_id] += increase
        remaining_global -= increase
        remaining_turnover -= increase
        if remaining_global <= 0 or remaining_turnover <= 0:
            break

    decisions: list[ResearchRebalanceDecision] = []
    for request in sorted(requests, key=lambda x: x.experiment_id):
        experiment_id = request.experiment_id
        prev = previous[experiment_id]
        out = final[experiment_id]
        inc = max(Decimal("0"), out - prev)
        dec = max(Decimal("0"), prev - out)
        if status[experiment_id] in hard_zero:
            reason = f"status {status[experiment_id]} requires immediate full risk reclamation"
        elif out < target[experiment_id]:
            reason = "target only partially reached because global or turnover budget constrained increases"
        elif out < prev:
            reason = "allocation reduced immediately to fresh evidence-based target"
        else:
            reason = "allocation moved to current target within bounded turnover"
        decisions.append(
            ResearchRebalanceDecision(experiment_id, prev, target[experiment_id], out, inc, dec, reason)
        )

    final_total = sum(final.values(), Decimal("0"))
    increase_used = turnover_budget - remaining_turnover
    if final_total > budget or increase_used > turnover_budget:
        raise RuntimeError("research rebalance violated portfolio safety bounds")

    return ResearchRebalancePlan(budget, turnover_budget, increase_used, final_total, tuple(decisions))
