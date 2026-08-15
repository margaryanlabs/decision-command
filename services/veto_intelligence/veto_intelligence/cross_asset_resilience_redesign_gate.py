from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal, Sequence

from .cross_asset_resilience_redesign_planner import ResilienceRedesignPlan

ActionState = Literal["PLANNED", "RESEARCHING", "VALIDATED", "FAILED"]
Decision = Literal["BLOCK", "RESEARCH_ONLY", "READY_FOR_RESTRESS"]


@dataclass(frozen=True)
class ResilienceActionValidation:
    action_id: str
    state: ActionState
    posterior_strength: Decimal
    independent_windows: int
    holdout_pass: bool
    provenance_pass: bool


@dataclass(frozen=True)
class ResilienceRedesignDecision:
    decision: Decision
    size_multiplier: Decimal
    pending_action_ids: tuple[str, ...]
    failed_action_ids: tuple[str, ...]
    reason: str


def gate_resilience_redesign(
    plan: ResilienceRedesignPlan,
    validations: Sequence[ResilienceActionValidation],
    *,
    upstream_size_multiplier: Decimal,
) -> ResilienceRedesignDecision:
    """Require every selected redesign action to earn independent evidence before re-stress.

    This gate never grants live capital. READY_FOR_RESTRESS means only that the architecture
    may be stress-tested again using the modified dependency/provider graph.
    """
    if plan.state == "INSUFFICIENT" or not plan.selected:
        return ResilienceRedesignDecision("BLOCK", Decimal("0"), (), (), "no bounded redesign plan")

    by_id = {v.action_id: v for v in validations}
    selected_ids = tuple(item.action_id for item in plan.selected)
    pending: list[str] = []
    failed: list[str] = []

    for action_id in selected_ids:
        v = by_id.get(action_id)
        if v is None:
            pending.append(action_id)
            continue
        if v.state == "FAILED":
            failed.append(action_id)
            continue
        if v.state != "VALIDATED":
            pending.append(action_id)
            continue
        if Decimal(v.posterior_strength) < Decimal("0.90") or v.independent_windows < 3 or not v.holdout_pass or not v.provenance_pass:
            pending.append(action_id)

    if failed:
        return ResilienceRedesignDecision("BLOCK", Decimal("0"), tuple(sorted(pending)), tuple(sorted(failed)), "one or more redesign actions failed validation")
    if pending:
        cap = min(Decimal(upstream_size_multiplier), Decimal("0.02"))
        return ResilienceRedesignDecision("RESEARCH_ONLY", max(Decimal("0"), cap), tuple(sorted(pending)), (), "redesign remains in bounded SHADOW research")

    return ResilienceRedesignDecision(
        "READY_FOR_RESTRESS",
        Decimal("0"),
        (),
        (),
        "all redesign actions validated; rerun required systemic stress scenarios before any admission",
    )
