from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal, Sequence

from .cross_venue_lead_lag import _corr
from .event_regime_classifier import EventType

AssetClass = Literal["MACRO", "INDEX", "CRYPTO_SPOT", "CRYPTO_PERP", "OTHER"]
PropagationState = Literal["CLEAR", "WATCH", "FRAGMENTED", "INSUFFICIENT"]
ShockOrigin = Literal["MACRO", "CRYPTO_NATIVE", "MIXED", "UNKNOWN"]


@dataclass(frozen=True)
class AssetReturnSeries:
    asset: str
    asset_class: AssetClass
    returns_bps: tuple[Decimal, ...]
    age_ms: int


@dataclass(frozen=True)
class CrossAssetEdge:
    source_asset: str
    target_asset: str
    lag_steps: int
    forward_correlation: Decimal
    reverse_correlation: Decimal
    strength: Decimal
    confidence: Decimal


@dataclass(frozen=True)
class CrossAssetNode:
    asset: str
    asset_class: AssetClass
    outgoing_strength: Decimal
    incoming_strength: Decimal
    causal_score: Decimal


@dataclass(frozen=True)
class CrossAssetPropagationGraph:
    event_type: EventType
    state: PropagationState
    shock_origin: ShockOrigin
    origin_asset: str | None
    origin_score: Decimal
    edges: tuple[CrossAssetEdge, ...]
    nodes: tuple[CrossAssetNode, ...]
    reason: str


def build_cross_asset_propagation_graph(
    series: Sequence[AssetReturnSeries],
    *,
    event_type: EventType = "NORMAL",
    max_lag_steps: int = 4,
    min_points: int = 32,
    stale_age_ms: int = 5000,
    min_forward_correlation: Decimal = Decimal("0.28"),
    min_directional_separation: Decimal = Decimal("0.10"),
    min_edge_confidence: Decimal = Decimal("0.42"),
    min_origin_score: Decimal = Decimal("0.18"),
) -> CrossAssetPropagationGraph:
    """Build a conservative directed macro->crypto propagation network.

    The graph does not infer economic causality from correlation alone. It only records
    repeatable temporal precedence across fresh independent series and is therefore a
    SHADOW/PAPER admission feature. Weak/reciprocal evidence fails closed to WATCH.
    """
    valid = [s for s in series if len(s.returns_bps) >= min_points and s.age_ms < stale_age_ms]
    if len(valid) < 2:
        return CrossAssetPropagationGraph(event_type, "INSUFFICIENT", "UNKNOWN", None, Decimal("0"), (), (), "fewer than two fresh assets have enough history")

    edges: list[CrossAssetEdge] = []
    for i, source in enumerate(valid):
        for target in valid[i + 1:]:
            best_fwd = (Decimal("0"), 0)
            best_rev = (Decimal("0"), 0)
            n = min(len(source.returns_bps), len(target.returns_bps))
            for lag in range(1, max_lag_steps + 1):
                if n <= lag + 8:
                    continue
                fwd = _corr(source.returns_bps[-n:-lag], target.returns_bps[-n + lag:])
                rev = _corr(target.returns_bps[-n:-lag], source.returns_bps[-n + lag:])
                if fwd > best_fwd[0]:
                    best_fwd = (fwd, lag)
                if rev > best_rev[0]:
                    best_rev = (rev, lag)
            fwd, fwd_lag = best_fwd
            rev, rev_lag = best_rev
            sep = fwd - rev
            if fwd >= min_forward_correlation and sep >= min_directional_separation:
                confidence = min(Decimal("1"), fwd * Decimal("0.6") + sep)
                if confidence >= min_edge_confidence:
                    edges.append(CrossAssetEdge(source.asset, target.asset, fwd_lag, fwd, rev, sep * confidence, confidence))
            elif rev >= min_forward_correlation and -sep >= min_directional_separation:
                confidence = min(Decimal("1"), rev * Decimal("0.6") - sep)
                if confidence >= min_edge_confidence:
                    edges.append(CrossAssetEdge(target.asset, source.asset, rev_lag, rev, fwd, (-sep) * confidence, confidence))

    nodes: list[CrossAssetNode] = []
    for asset in valid:
        outgoing = sum((e.strength for e in edges if e.source_asset == asset.asset), Decimal("0"))
        incoming = sum((e.strength for e in edges if e.target_asset == asset.asset), Decimal("0"))
        nodes.append(CrossAssetNode(asset.asset, asset.asset_class, outgoing, incoming, outgoing - incoming))

    ranked = sorted(nodes, key=lambda x: x.causal_score, reverse=True)
    top = ranked[0]
    if not edges or top.causal_score < min_origin_score:
        return CrossAssetPropagationGraph(event_type, "WATCH", "UNKNOWN", None, top.causal_score, tuple(edges), tuple(nodes), "temporal propagation evidence is weak or reciprocal")

    macro_strength = sum((n.causal_score for n in nodes if n.asset_class in {"MACRO", "INDEX"} and n.causal_score > 0), Decimal("0"))
    crypto_strength = sum((n.causal_score for n in nodes if n.asset_class in {"CRYPTO_SPOT", "CRYPTO_PERP"} and n.causal_score > 0), Decimal("0"))
    if top.asset_class in {"MACRO", "INDEX"} and macro_strength > crypto_strength * Decimal("1.20"):
        origin: ShockOrigin = "MACRO"
    elif top.asset_class in {"CRYPTO_SPOT", "CRYPTO_PERP"} and crypto_strength > macro_strength * Decimal("1.20"):
        origin = "CRYPTO_NATIVE"
    elif macro_strength > 0 and crypto_strength > 0:
        origin = "MIXED"
    else:
        origin = "UNKNOWN"

    reachable = {e.target_asset for e in edges if e.source_asset == top.asset}
    state: PropagationState = "CLEAR" if len(reachable) >= 1 else "FRAGMENTED"
    reason = f"{origin.lower()} shock propagation led by {top.asset}" if state == "CLEAR" else "origin exists but propagation path is fragmented"
    return CrossAssetPropagationGraph(event_type, state, origin, top.asset, top.causal_score, tuple(edges), tuple(nodes), reason)
