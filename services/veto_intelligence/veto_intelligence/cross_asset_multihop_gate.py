from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal

from .cross_asset_multihop import MultiHopPropagationAssessment

Action = Literal["ALLOW", "REDUCE", "NO_TRADE"]


@dataclass(frozen=True)
class MultiHopAdmissionDecision:
    action: Action
    size_multiplier: Decimal
    reason: str


def assess_multihop_admission(
    path: MultiHopPropagationAssessment,
    *,
    target_asset: str,
) -> MultiHopAdmissionDecision:
    """Gate a target asset using only the still-open suffix of a calibrated propagation chain."""
    if path.state in {"BROKEN", "INSUFFICIENT", "FULLY_PRICED"}:
        return MultiHopAdmissionDecision("NO_TRADE", Decimal("0"), f"multi-hop path is {path.state.lower()}")

    # The requested target must be reachable through an open hop. A priced upstream hop
    # does not keep its own target tradable, but it may feed an open downstream hop.
    open_targets = {target for _, target in path.open_hops}
    if target_asset not in open_targets:
        return MultiHopAdmissionDecision("NO_TRADE", Decimal("0"), f"{target_asset} has no remaining open transmission hop")

    if path.state == "PARTIAL":
        return MultiHopAdmissionDecision(
            "REDUCE",
            min(Decimal("0.50"), path.residual_size_multiplier),
            "upstream propagation is already priced; only the open downstream suffix remains eligible",
        )

    return MultiHopAdmissionDecision(
        "ALLOW" if path.residual_size_multiplier >= Decimal("0.50") else "REDUCE",
        path.residual_size_multiplier,
        "target remains inside an open calibrated multi-hop propagation window",
    )
