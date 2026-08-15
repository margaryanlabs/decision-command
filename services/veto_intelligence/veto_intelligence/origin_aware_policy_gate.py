from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal

from .cross_asset_propagation import ShockOrigin
from .cross_asset_propagation_shift import CrossAssetPropagationShift

PolicyFamily = Literal["MACRO_IMPULSE", "CRYPTO_MOMENTUM", "LIQUIDATION", "MEAN_REVERSION", "SCALP"]
GateAction = Literal["ALLOW", "REDUCE", "NO_TRADE"]


@dataclass(frozen=True)
class OriginAwarePolicyDecision:
    action: GateAction
    allowed_families: tuple[PolicyFamily, ...]
    size_multiplier: Decimal
    reason: str


def select_policy_families_for_origin(
    shock_origin: ShockOrigin,
    *,
    event_type: str,
    propagation_shift: CrossAssetPropagationShift | None = None,
) -> OriginAwarePolicyDecision:
    if propagation_shift is not None:
        if propagation_shift.state in {"SHIFTED", "INSUFFICIENT"}:
            return OriginAwarePolicyDecision("NO_TRADE", (), Decimal("0"), "cross-asset propagation regime is not trusted")
        if propagation_shift.state == "DECAYING":
            cap = min(Decimal("0.25"), propagation_shift.trust_multiplier)
        else:
            cap = Decimal("1")
    else:
        cap = Decimal("0.50")

    event = event_type.upper()
    if shock_origin == "MACRO":
        families: tuple[PolicyFamily, ...] = ("MACRO_IMPULSE", "SCALP")
    elif shock_origin == "CRYPTO_NATIVE":
        families = ("CRYPTO_MOMENTUM", "LIQUIDATION", "SCALP") if event == "LIQUIDATION_CASCADE" else ("CRYPTO_MOMENTUM", "SCALP")
    elif shock_origin == "MIXED":
        return OriginAwarePolicyDecision("REDUCE", ("SCALP",), min(cap, Decimal("0.20")), "macro and crypto-native impulse compete; only bounded scalp exploration is allowed")
    else:
        return OriginAwarePolicyDecision("NO_TRADE", (), Decimal("0"), "primary shock origin is unknown")

    if cap < Decimal("1"):
        return OriginAwarePolicyDecision("REDUCE", families, cap, "origin is identified but propagation prior is not fully stable")
    return OriginAwarePolicyDecision("ALLOW", families, Decimal("1"), f"{shock_origin.lower()} origin maps to dedicated policy families")
