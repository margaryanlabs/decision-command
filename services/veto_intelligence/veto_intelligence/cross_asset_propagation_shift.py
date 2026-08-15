from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal

from .cross_asset_propagation import CrossAssetPropagationGraph

ShiftState = Literal["STABLE", "DECAYING", "SHIFTED", "INSUFFICIENT"]


@dataclass(frozen=True)
class CrossAssetPropagationShift:
    state: ShiftState
    baseline_origin: str | None
    current_origin: str | None
    origin_score_retention: Decimal
    edge_overlap: Decimal
    trust_multiplier: Decimal
    reason: str


def assess_cross_asset_propagation_shift(
    baseline: CrossAssetPropagationGraph,
    current: CrossAssetPropagationGraph,
    *,
    stable_retention: Decimal = Decimal("0.70"),
    stable_overlap: Decimal = Decimal("0.55"),
    shifted_overlap: Decimal = Decimal("0.20"),
) -> CrossAssetPropagationShift:
    if baseline.state in {"INSUFFICIENT", "FRAGMENTED"} or current.state == "INSUFFICIENT":
        return CrossAssetPropagationShift("INSUFFICIENT", baseline.origin_asset, current.origin_asset, Decimal("0"), Decimal("0"), Decimal("0"), "cross-asset baseline/current evidence is insufficient")

    retention = Decimal("0")
    if baseline.origin_score > 0:
        retention = max(Decimal("0"), min(Decimal("1"), current.origin_score / baseline.origin_score))

    b_edges = {(e.source_asset, e.target_asset) for e in baseline.edges}
    c_edges = {(e.source_asset, e.target_asset) for e in current.edges}
    union = b_edges | c_edges
    overlap = Decimal(len(b_edges & c_edges)) / Decimal(len(union)) if union else Decimal("1")

    origin_changed = baseline.origin_asset is not None and current.origin_asset is not None and baseline.origin_asset != current.origin_asset
    type_changed = baseline.shock_origin != "UNKNOWN" and current.shock_origin != "UNKNOWN" and baseline.shock_origin != current.shock_origin

    if origin_changed or type_changed or current.state == "FRAGMENTED" or overlap <= shifted_overlap:
        return CrossAssetPropagationShift("SHIFTED", baseline.origin_asset, current.origin_asset, retention, overlap, Decimal("0"), "cross-asset shock origin or propagation topology changed; prior revoked")

    if current.state == "WATCH" or retention < stable_retention or overlap < stable_overlap:
        trust = max(Decimal("0.10"), min(Decimal("0.50"), retention * overlap))
        return CrossAssetPropagationShift("DECAYING", baseline.origin_asset, current.origin_asset, retention, overlap, trust, "cross-asset propagation is decaying; prior heavily discounted")

    return CrossAssetPropagationShift("STABLE", baseline.origin_asset, current.origin_asset, retention, overlap, min(Decimal("1"), retention * overlap), "shock origin and propagation topology remain stable")
