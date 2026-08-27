from __future__ import annotations

from dataclasses import dataclass


TRACE_VERSION = "decision-execution-trace-v1"


@dataclass(slots=True, frozen=True)
class DecisionTrace:
    trace_id: str
    decision_id: str
    intelligence_assessment_id: str | None
    allocation_assessment_id: str | None
    execution_plan_id: str | None
    execution_outcome_id: str | None
    market_outcome_id: str | None
    decision_state: str
    expected_edge_bps: float | None
    approved_notional_usd: float | None
    predicted_execution_cost_bps: float | None
    realized_execution_cost_bps: float | None
    forward_return_bps: float | None
    net_edge_bps: float | None
    edge_stage: str
    version: str = TRACE_VERSION


def compute_net_edge(
    *,
    expected_edge_bps: float | None,
    predicted_execution_cost_bps: float | None,
    realized_execution_cost_bps: float | None,
    forward_return_bps: float | None,
) -> tuple[float | None, str]:
    if forward_return_bps is None:
        if expected_edge_bps is None:
            return None, "UNRESOLVED"
        cost = realized_execution_cost_bps
        if cost is None:
            cost = predicted_execution_cost_bps
        if cost is None:
            return expected_edge_bps, "PRE_EXECUTION_EXPECTED"
        return round(expected_edge_bps - cost, 3), "POST_EXECUTION_EXPECTED"

    cost = realized_execution_cost_bps
    if cost is None:
        cost = predicted_execution_cost_bps or 0.0
    return round(forward_return_bps - cost, 3), "REALIZED_NET_EDGE"
