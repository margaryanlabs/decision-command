from __future__ import annotations
from dataclasses import dataclass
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


def build_tactical_signal(f: dict[str, float], safety: SafetyScore, spec: TacticalSpec = CHAMPION) -> TacticalSignal:
    """Research/shadow signal. Describes setup quality; never emits BUY/SELL."""
    ofi = f.get("order_flow_imbalance", 0.0)
    micro = f.get("microprice_edge_bps", 0.0)
    depth = f.get("depth_imbalance", 0.0)
    divergence = f.get("cvd_price_divergence", 0.0)
    liq_skew = f.get("liquidation_skew", 0.0)
    data_quality = clamp(f.get("data_quality_score", 0.0))
    data_status = str(f.get("data_quality_status", "INVALID"))
    regime = classify_regime(f)
    adj = spec.regime_adjustments.get(regime, {})
    flow_multiplier = float(adj.get("flow_multiplier", 1.0))
    quality_bonus = float(adj.get("quality_bonus", 0.0))

    flow_alignment = clamp((abs(ofi) * 45 + min(abs(micro), 5) * 5 + abs(depth) * 25) * flow_multiplier)
    continuation = 100.0 - clamp(divergence * 70 + max(0.0, f.get("quote_churn_z", 0.0)) * 10)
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

    evidence = [
        f"Model {spec.version}",
        f"Regime {regime}",
        f"Data Quality {data_quality:.0f}/100 ({data_status})",
        f"Market Safety {safety.safety_score:.0f}/100 ({safety.verdict})",
        f"Order-flow imbalance {ofi:+.2f}",
        f"Microprice edge {micro:+.2f} bps",
        f"Depth imbalance {depth:+.2f}",
    ]
    if divergence >= .5: evidence.append("Price/flow divergence is active")
    if abs(f.get("venue_dislocation_bps", 0.0)) >= 8: evidence.append("Cross-venue consensus is degraded")
    if data_status != "GOOD": evidence.append("Tactical confidence is capped because market-data quality is not GOOD")
    invalidation = list(safety.reevaluate_when)
    if data_status != "GOOD": invalidation.append("Wait for market-data quality to return to GOOD before relying on directional setup quality.")
    if bias != "NEUTRAL": invalidation.append("Directional lean invalidates if order flow and microprice flip against the observed side.")

    base_confidence = min(.79, .45 + quality / 300)
    quality_cap = .79 if data_status == "GOOD" else .49 if data_status == "DEGRADED" else .20
    confidence = min(base_confidence, quality_cap)
    return TacticalSignal(quality, safety.verdict, action, bias, confidence, evidence, invalidation, spec.version)
