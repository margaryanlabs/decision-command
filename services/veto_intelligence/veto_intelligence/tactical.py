from __future__ import annotations
from dataclasses import dataclass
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


def clamp(v: float, lo: float = 0.0, hi: float = 100.0) -> float:
    return max(lo, min(hi, v))


def build_tactical_signal(f: dict[str, float], safety: SafetyScore) -> TacticalSignal:
    """Research/shadow signal. Describes setup quality; never emits BUY/SELL."""
    ofi = f.get("order_flow_imbalance", 0.0)
    micro = f.get("microprice_edge_bps", 0.0)
    depth = f.get("depth_imbalance", 0.0)
    ret = f.get("return_bps", 0.0)
    divergence = f.get("cvd_price_divergence", 0.0)
    liq_skew = f.get("liquidation_skew", 0.0)

    flow_alignment = clamp((abs(ofi) * 45 + min(abs(micro), 5) * 5 + abs(depth) * 25))
    continuation = 100.0 - clamp(divergence * 70 + max(0.0, f.get("quote_churn_z", 0.0)) * 10)
    quality = clamp(safety.safety_score * .55 + flow_alignment * .25 + continuation * .20)

    signed = ofi * .50 + max(-1.0, min(1.0, micro / 3.0)) * .20 + depth * .20 + liq_skew * .10
    bias = "LONG_LEAN" if signed >= .28 else "SHORT_LEAN" if signed <= -.28 else "NEUTRAL"

    if safety.verdict == "VETO": action = "SKIP"
    elif safety.verdict == "HIGH_RISK": action = "WAIT_OR_REDUCE"
    elif divergence >= .5: action = "DO_NOT_CHASE"
    elif safety.liquidity_risk >= 45: action = "LIMIT_PREFERRED"
    elif quality >= 72 and abs(signed) >= .28: action = "SETUP_OBSERVABLE"
    else: action = "WATCH"

    evidence = [f"Market Safety {safety.safety_score:.0f}/100 ({safety.verdict})", f"Order-flow imbalance {ofi:+.2f}", f"Microprice edge {micro:+.2f} bps", f"Depth imbalance {depth:+.2f}"]
    if divergence >= .5: evidence.append("Price/flow divergence is active")
    if abs(f.get("venue_dislocation_bps", 0.0)) >= 8: evidence.append("Cross-venue consensus is degraded")
    invalidation = list(safety.reevaluate_when)
    if bias != "NEUTRAL": invalidation.append("Directional lean invalidates if order flow and microprice flip against the observed side.")

    # Confidence is capped in shadow mode. Promotion requires calibrated forward outcomes.
    confidence = min(.79, .45 + quality / 300)
    return TacticalSignal(quality, safety.verdict, action, bias, confidence, evidence, invalidation)
