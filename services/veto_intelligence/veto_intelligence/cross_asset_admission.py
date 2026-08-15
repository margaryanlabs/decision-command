from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal

from .cross_asset_propagation import CrossAssetPropagationGraph

AdmissionAction = Literal["ALLOW", "REDUCE", "NO_TRADE"]
TradeSide = Literal["LONG", "SHORT"]


@dataclass(frozen=True)
class CrossAssetAdmissionDecision:
    action: AdmissionAction
    size_multiplier: Decimal
    reason: str


def assess_cross_asset_admission(
    graph: CrossAssetPropagationGraph,
    *,
    trade_side: TradeSide,
    target_asset: str,
    target_impulse_bps: Decimal,
    origin_impulse_bps: Decimal | None,
) -> CrossAssetAdmissionDecision:
    """Gate SHADOW admission using cross-asset propagation without pretending causality.

    A missing/fragmented propagation graph fails closed. A WATCH graph can only support
    reduced-size exploration. When a trusted origin exists, directionally contradictory
    origin/target impulses block the trade instead of allowing a downstream signal to
    overrule primary-shock evidence.
    """
    if graph.state in {"INSUFFICIENT", "FRAGMENTED"}:
        return CrossAssetAdmissionDecision("NO_TRADE", Decimal("0"), "cross-asset propagation evidence is unavailable or fragmented")

    if graph.origin_asset is None or graph.shock_origin == "UNKNOWN":
        return CrossAssetAdmissionDecision("REDUCE", Decimal("0.25"), "shock origin is not independently established")

    if origin_impulse_bps is not None:
        expected_positive = trade_side == "LONG"
        target_positive = target_impulse_bps > 0
        origin_positive = origin_impulse_bps > 0
        if target_impulse_bps != 0 and target_positive != expected_positive:
            return CrossAssetAdmissionDecision("NO_TRADE", Decimal("0"), f"{target_asset} impulse contradicts requested trade direction")
        if origin_impulse_bps != 0 and origin_positive != target_positive:
            return CrossAssetAdmissionDecision("NO_TRADE", Decimal("0"), "primary shock impulse and target impulse disagree; propagation thesis is invalid")

    if graph.state == "WATCH":
        return CrossAssetAdmissionDecision("REDUCE", Decimal("0.25"), "cross-asset propagation is WATCH; exploration only")

    if graph.shock_origin == "MIXED":
        return CrossAssetAdmissionDecision("REDUCE", Decimal("0.50"), "macro and crypto-native origin evidence are mixed")

    return CrossAssetAdmissionDecision("ALLOW", Decimal("1"), f"{graph.shock_origin.lower()} propagation path is directionally consistent")
