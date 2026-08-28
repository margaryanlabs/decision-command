from __future__ import annotations

from dataclasses import dataclass
from enum import StrEnum

from .execution_router import ExecutionPlan, ExecutionSlice
from .market_simulator import StressResult, stress_authority


EXECUTION_AGENT_VERSION = "execution-agent-v2"


class ExecutionTactic(StrEnum):
    PASSIVE = "PASSIVE"
    TWAP = "TWAP"
    ADAPTIVE = "ADAPTIVE"
    URGENT = "URGENT"


@dataclass(frozen=True, slots=True)
class ChildSlice:
    sequence: int
    venue: str
    notional_usd: float
    tactic: ExecutionTactic
    maximum_cost_bps: float | None
    wait_seconds: int


@dataclass(frozen=True, slots=True)
class ExecutionAgentPlan:
    state: str
    tactic: ExecutionTactic | None
    approved_notional_usd: float
    child_slices: tuple[ChildSlice, ...]
    reevaluate_after_each_slice: bool
    reasons: tuple[str, ...]
    version: str = EXECUTION_AGENT_VERSION

    @property
    def paper_executable(self) -> bool:
        return self.state == "READY"


def _choose_tactic(*, volatility_risk: float, urgency: float, base_cost_bps: float | None, venue_count: int) -> ExecutionTactic:
    if urgency >= 0.80:
        return ExecutionTactic.URGENT
    if volatility_risk >= 0.70 or (base_cost_bps is not None and base_cost_bps >= 12.0):
        return ExecutionTactic.ADAPTIVE
    if venue_count <= 1:
        return ExecutionTactic.TWAP
    return ExecutionTactic.PASSIVE


def build_execution_agent_plan(
    execution: ExecutionPlan,
    *,
    requested_notional_usd: float,
    stress_results: tuple[StressResult, ...],
    volatility_risk: float,
    urgency: float = 0.35,
    maximum_child_notional_usd: float = 1_000.0,
) -> ExecutionAgentPlan:
    reasons: list[str] = []
    if requested_notional_usd <= 0:
        reasons.append("requested notional must be positive")
    if maximum_child_notional_usd <= 0:
        reasons.append("maximum child notional must be positive")
    if execution.state != "ROUTE":
        reasons.extend(execution.reasons or (f"execution route state is {execution.state}",))
    stress_state = stress_authority(stress_results)
    if stress_state == "VETO":
        reasons.append("stress simulator vetoed execution authority")
    if execution.routable_notional_usd < requested_notional_usd * 0.90:
        reasons.append("execution capacity does not cover enough of requested notional")
    if reasons:
        return ExecutionAgentPlan("WAIT", None, 0.0, (), True, tuple(dict.fromkeys(reasons)))

    approved = min(requested_notional_usd, execution.routable_notional_usd)
    tactic = _choose_tactic(
        volatility_risk=max(0.0, min(1.0, volatility_risk)),
        urgency=max(0.0, min(1.0, urgency)),
        base_cost_bps=execution.weighted_cost_bps,
        venue_count=len(execution.slices),
    )

    children: list[ChildSlice] = []
    remaining = approved
    seq = 1
    for route in execution.slices:
        route_remaining = min(route.notional_usd, remaining)
        while route_remaining > 1e-9:
            clip = min(route_remaining, maximum_child_notional_usd)
            wait = 0 if tactic is ExecutionTactic.URGENT else 5 if tactic is ExecutionTactic.ADAPTIVE else 15 if tactic is ExecutionTactic.TWAP else 20
            maximum_cost = None if route.estimated_cost_bps is None else round(route.estimated_cost_bps * (1.6 if tactic is ExecutionTactic.URGENT else 1.35), 3)
            children.append(ChildSlice(seq, route.venue, round(clip, 2), tactic, maximum_cost, wait))
            seq += 1
            route_remaining -= clip
            remaining -= clip
            if remaining <= 1e-9:
                break
        if remaining <= 1e-9:
            break

    routed = sum(row.notional_usd for row in children)
    if routed < approved * 0.99:
        return ExecutionAgentPlan("WAIT", tactic, 0.0, tuple(children), True, ("child-slice plan no longer covers approved notional",))

    return ExecutionAgentPlan(
        "READY",
        tactic,
        round(approved, 2),
        tuple(children),
        True,
        ("stress state WATCH: reevaluate after every child slice",) if stress_state == "WATCH" else (),
    )
