from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal

from .cross_asset_multihop_gate import MultiHopAdmissionDecision
from .cross_asset_residual_distribution import ResidualEdgeAssessment

Action = Literal["ALLOW", "REDUCE", "NO_TRADE"]


@dataclass(frozen=True)
class ResidualAdmissionDecision:
    action: Action
    size_multiplier: Decimal
    reason: str


def assess_residual_admission(
    base: MultiHopAdmissionDecision,
    residual: ResidualEdgeAssessment,
) -> ResidualAdmissionDecision:
    """Combine path availability with probabilistic residual edge using the strictest gate."""
    if base.action == "NO_TRADE":
        return ResidualAdmissionDecision("NO_TRADE", Decimal("0"), base.reason)

    if residual.state in {"ADVERSE", "INSUFFICIENT"}:
        return ResidualAdmissionDecision(
            "NO_TRADE",
            Decimal("0"),
            f"residual distribution is {residual.state.lower()}; {residual.reason}",
        )

    size = min(base.size_multiplier, residual.size_multiplier)
    if size <= 0:
        return ResidualAdmissionDecision("NO_TRADE", Decimal("0"), "no residual risk budget survives combined gates")

    if base.action == "REDUCE" or residual.state == "THIN" or size < Decimal("0.50"):
        return ResidualAdmissionDecision(
            "REDUCE",
            size,
            f"probabilistic residual edge is bounded; {base.reason}; {residual.reason}",
        )

    return ResidualAdmissionDecision(
        "ALLOW",
        size,
        f"open propagation path and residual distribution both survive execution/downside checks; {residual.reason}",
    )
