from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal

from .cross_asset_admission import CrossAssetAdmissionDecision
from .cross_asset_transmission import CrossAssetTransmissionAssessment

GateAction = Literal["ALLOW", "REDUCE", "NO_TRADE"]


@dataclass(frozen=True)
class CrossAssetTransmissionGateDecision:
    action: GateAction
    size_multiplier: Decimal
    reason: str


def apply_transmission_gate(
    base: CrossAssetAdmissionDecision,
    transmission: CrossAssetTransmissionAssessment,
) -> CrossAssetTransmissionGateDecision:
    """Combine origin/propagation admission with lag/amplitude timing conservatively."""
    if base.action == "NO_TRADE":
        return CrossAssetTransmissionGateDecision("NO_TRADE", Decimal("0"), base.reason)

    if transmission.state in {"LATE", "ALREADY_PRICED", "INSUFFICIENT"}:
        return CrossAssetTransmissionGateDecision(
            "NO_TRADE",
            Decimal("0"),
            f"{base.reason}; transmission={transmission.state.lower()}: {transmission.reason}",
        )

    combined = min(base.size_multiplier, transmission.size_multiplier)
    if combined <= 0:
        return CrossAssetTransmissionGateDecision("NO_TRADE", Decimal("0"), "combined cross-asset transmission allocation is zero")

    if base.action == "REDUCE" or transmission.state == "EARLY" or combined < Decimal("1"):
        return CrossAssetTransmissionGateDecision(
            "REDUCE",
            combined,
            f"{base.reason}; {transmission.reason}",
        )

    return CrossAssetTransmissionGateDecision("ALLOW", combined, f"{base.reason}; {transmission.reason}")
