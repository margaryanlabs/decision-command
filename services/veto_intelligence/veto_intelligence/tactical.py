from __future__ import annotations
from dataclasses import dataclass
from .confidence import decompose_confidence
from .model_specs import CHAMPION, TacticalSpec
from .regime import classify_regime
from .safety import SafetyScore

@dataclass(slots=True)
class TacticalSignal:
    setup_quality: float
    environment: str
    action: str
    bias: str
    confidence: float
    evidence: list[str]
    invalidation: list[str]
    model_version: str = CHAMPION.version


def clamp(v: float, lo: float = 0.0, hi: float = 100.0) -> float:
    return max(lo, min(hi, v))


def build_tactical_signal(f: dict[str, object], safety: SafetyScore, spec: TacticalSpec = CHAMPION) -> TacticalSignal:
    """Research/shadow signal. Describes setup quality; never emits BUY/SELL."""
    ofi = float(f.get("order_flow_imbalance") or 0.0)
    micro = float(f.get("microprice_edge_bps") or 0.0)
    depth = float(f.get("depth_imbalance") or 0.0)
    divergence = float(f.get("cvd_price_divergence") or 0.0)
    liq_skew = float(f.get("liquidation_skew") or 0.0)
    data_quality = clamp(float(f.get("data_quality_score") or 0.0))
    data_status = str(f.get("data_quality_status", "INVALID"))
    regime = classify_regime(f)  # type: ignore[arg-type]
    adj = spec.regime_adjustments.get(regime, {})
    flow_multiplier = float(adj.get("flow_multiplier", 1.0))
    quality_bonus = float(adj.get("quality_bonus", 0.0))

    flow_alignment = clamp((abs(ofi) * 45 + min(abs(micro), 5) * 5 + abs(depth) * 25) * flow_multiplier)
    continuation = 100.0 - clamp(divergence * 70 + max(0.0, float(f.get("quote_churn_z") or 0.0)) * 10)
    quality = clamp(safety.safety_score * spec.safety_weight + flow_alignment * spec.flow_weight + continuation * spec.continuation_weight + quality_bonus)
    if data_quality < 100:
        quality = min(quality, data_quality)

    signed = (
        ofi * spec.bias_ofi
        + max(-1.0, min(1.0, micro / 3.0)) * spec.bias_micro
        + depth * spec.bias_depth
        + liq_skew * spec.bias_liquidation
    )
    bias = "LONG_LEAN" if signed >= .28 else "SHORT_LEAN" if signed <= -.28 else "NEUTRAL"

    if data_status == "INVALID": action = "SKIP"
    elif data_status == "DEGRADED": action = "WAIT_OR_REDUCE"
    elif safety.verdict == "VETO": action = "SKIP"
    elif safety.verdict == "HIGH_RISK": action = "WAIT_OR_REDUCE"
    elif divergence >= .5: action = "DO_NOT_CHASE"
    elif safety.liquidity_risk >= 45: action = "LIMIT_PREFERRED"
    elif quality >= 72 and abs(signed) >= .28: action = "SETUP_OBSERVABLE"
    else: action = "WATCH"

    confidence_profile = decompose_confidence(f, safety.safety_score)
    evidence = [
        f"Model {spec.version}",
        f"Regime {regime}",
        f"Confidence {confidence_profile.overall:.0f}/100 ({confidence_profile.status})",
        f"Confidence inputs: data {confidence_profile.data_quality:.0f}, feed {confidence_profile.feed_integrity:.0f}, structure {confidence_profile.structure_strength:.0f}, safety {confidence_profile.market_safety:.0f}",
        f"Data Quality {data_quality:.0f}/100 ({data_status})",
        f"Market Safety {safety.safety_score:.0f}/100 ({safety.verdict})",
        f"Order-flow imbalance {ofi:+.2f}",
        f"Microprice edge {micro:+.2f} bps",
        f"Depth imbalance {depth:+.2f}",
    ]
    if divergence >= .5: evidence.append("Price/flow divergence is active")
    if abs(float(f.get("venue_dislocation_bps") or 0.0)) >= 8: evidence.append("Cross-venue consensus is degraded")
    if data_status != "GOOD": evidence.append("Tactical confidence is capped because market-data quality is not GOOD")
    invalidation = list(safety.reevaluate_when)
    if data_status != "GOOD": invalidation.append("Wait for market-data quality to return to GOOD before relying on directional setup quality.")
    if confidence_profile.status == "LOW": invalidation.append("Wait for confidence inputs to recover before treating the setup as actionable research evidence.")
    if bias != "NEUTRAL": invalidation.append("Directional lean invalidates if order flow and microprice flip against the observed side.")

    quality_cap = .79 if data_status == "GOOD" else .49 if data_status == "DEGRADED" else .20
    confidence = min(.79, confidence_profile.overall / 100.0, quality_cap)
    return TacticalSignal(quality, safety.verdict, action, bias, confidence, evidence, invalidation, spec.version)
