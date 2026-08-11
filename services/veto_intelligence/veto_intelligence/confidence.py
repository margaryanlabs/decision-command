from __future__ import annotations

from dataclasses import dataclass


def clamp(v: float, lo: float = 0.0, hi: float = 100.0) -> float:
    return max(lo, min(hi, v))


@dataclass(slots=True)
class ConfidenceProfile:
    overall: float
    data_quality: float
    feed_integrity: float
    structure_strength: float
    market_safety: float
    status: str


def decompose_confidence(features: dict[str, object], market_safety_score: float) -> ConfidenceProfile:
    data_quality = clamp(float(features.get("data_quality_score") or 0.0))
    feed_integrity = clamp(float(features.get("feed_integrity_score") or 0.0))
    ofi = abs(float(features.get("order_flow_imbalance") or 0.0))
    micro = min(abs(float(features.get("microprice_edge_bps") or 0.0)), 5.0) / 5.0
    depth = abs(float(features.get("depth_imbalance") or 0.0))
    structure_strength = clamp((ofi * .45 + micro * .30 + depth * .25) * 100.0)
    market_safety = clamp(market_safety_score)

    # Confidence is deliberately bottleneck-sensitive: strong flow cannot compensate
    # for broken inputs. The minimum hard component contributes explicitly.
    weighted = data_quality*.34 + feed_integrity*.24 + structure_strength*.22 + market_safety*.20
    bottleneck = min(data_quality, feed_integrity)
    overall = min(weighted, bottleneck + 15.0)
    status = "LOW" if overall < 45 else "MEDIUM" if overall < 70 else "HIGH"
    return ConfidenceProfile(round(overall,2), data_quality, feed_integrity, round(structure_strength,2), market_safety, status)
