from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal

from .sequential_edge_monitor import SequentialEdgeState

Decision = Literal["ALLOW", "REDUCE", "QUARANTINE"]


@dataclass(frozen=True)
class SequentialEdgeGateDecision:
    decision: Decision
    allocation_cap: Decimal
    posterior_alive: Decimal
    reason: str


def gate_from_sequential_state(state: SequentialEdgeState) -> SequentialEdgeGateDecision:
    if state.state == "QUARANTINE":
        return SequentialEdgeGateDecision("QUARANTINE", Decimal("0"), state.posterior_alive, state.reason)
    if state.state == "WATCH":
        return SequentialEdgeGateDecision("REDUCE", Decimal("0.10"), state.posterior_alive, state.reason)
    return SequentialEdgeGateDecision("ALLOW", Decimal("1"), state.posterior_alive, state.reason)
