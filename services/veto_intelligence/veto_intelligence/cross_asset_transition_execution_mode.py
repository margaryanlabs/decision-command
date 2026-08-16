from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal

TransitionState = Literal["STABLE", "BOUNDARY", "UNSTABLE", "CONTAMINATED"]
ExecutionMode = Literal["NORMAL", "DEFENSIVE", "WAIT", "BLOCK"]
EntryStyle = Literal["NORMAL", "PASSIVE_ONLY", "NONE"]


@dataclass(frozen=True)
class TransitionExecutionPolicy:
    mode: ExecutionMode
    entry_style: EntryStyle
    allocation_cap: Decimal
    min_net_edge_bps: Decimal
    max_holding_minutes: int | None
    leverage_expansion_allowed: bool
    reason: str


def govern_transition_execution(
    *,
    transition_state: TransitionState,
    upstream_allocation: Decimal,
    baseline_min_net_edge_bps: Decimal,
    baseline_holding_minutes: int,
    provenance_valid: bool = True,
    boundary_allocation_cap: Decimal = Decimal("0.10"),
    boundary_edge_buffer_bps: Decimal = Decimal("2.0"),
    boundary_holding_multiplier: Decimal = Decimal("0.50"),
) -> TransitionExecutionPolicy:
    """Constrain execution while regime/context classification is transitioning.

    This layer is monotone: it can only preserve or reduce upstream risk. Boundary
    states prohibit aggressive/taker-style entry, demand additional net edge, shorten
    the holding horizon, and prohibit leverage expansion. Unstable or contaminated
    classification fails closed.
    """
    if upstream_allocation < 0:
        raise ValueError("upstream_allocation must be non-negative")
    if baseline_min_net_edge_bps < 0:
        raise ValueError("baseline_min_net_edge_bps must be non-negative")
    if baseline_holding_minutes <= 0:
        raise ValueError("baseline_holding_minutes must be positive")
    if boundary_allocation_cap < 0 or boundary_allocation_cap > 1:
        raise ValueError("boundary_allocation_cap must be within [0, 1]")
    if boundary_holding_multiplier <= 0 or boundary_holding_multiplier > 1:
        raise ValueError("boundary_holding_multiplier must be within (0, 1]")

    if not provenance_valid or transition_state == "CONTAMINATED":
        return TransitionExecutionPolicy(
            mode="BLOCK", entry_style="NONE", allocation_cap=Decimal("0"),
            min_net_edge_bps=baseline_min_net_edge_bps,
            max_holding_minutes=0, leverage_expansion_allowed=False,
            reason="transition classifier provenance is invalid or contaminated",
        )

    if transition_state == "UNSTABLE":
        return TransitionExecutionPolicy(
            mode="WAIT", entry_style="NONE", allocation_cap=Decimal("0"),
            min_net_edge_bps=baseline_min_net_edge_bps + boundary_edge_buffer_bps,
            max_holding_minutes=0, leverage_expansion_allowed=False,
            reason="context is unstable; wait for stabilization before new exposure",
        )

    if transition_state == "BOUNDARY":
        holding = max(1, int(Decimal(baseline_holding_minutes) * boundary_holding_multiplier))
        return TransitionExecutionPolicy(
            mode="DEFENSIVE",
            entry_style="PASSIVE_ONLY",
            allocation_cap=min(upstream_allocation, boundary_allocation_cap),
            min_net_edge_bps=baseline_min_net_edge_bps + boundary_edge_buffer_bps,
            max_holding_minutes=holding,
            leverage_expansion_allowed=False,
            reason="boundary regime: passive entry, higher edge hurdle, shorter horizon, no leverage expansion",
        )

    return TransitionExecutionPolicy(
        mode="NORMAL", entry_style="NORMAL", allocation_cap=upstream_allocation,
        min_net_edge_bps=baseline_min_net_edge_bps,
        max_holding_minutes=baseline_holding_minutes,
        leverage_expansion_allowed=True,
        reason="context is stable; preserve upstream execution constraints",
    )
