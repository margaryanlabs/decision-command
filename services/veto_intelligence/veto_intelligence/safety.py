from __future__ import annotations

from dataclasses import dataclass


def clamp(v: float, lo: float = 0.0, hi: float = 100.0) -> float:
    return max(lo, min(hi, v))


@dataclass(slots=True)
class SafetyScore:
    safety_score: float
    integrity_risk: float
    liquidity_risk: float
    crowding_risk: float
    liquidation_risk: float
    volatility_risk: float
    flow_risk: float
    venue_risk: float
    verdict: str
    reasons: list[str]
    reevaluate_when: list[str]


def score_market(features: dict[str, float]) -> SafetyScore:
    integrity_risk = clamp(100 - features.get("market_integrity_score", 100))
    liquidity_risk = clamp(max(0.0, features.get("liquidity_vacuum_z", 0.0)) * 22 + features.get("spread_bps", 0.0) * 3)
    crowding_risk = clamp(features.get("crowding_score", 0.0))
    liquidation_risk = clamp(max(0.0, features.get("liquidation_pressure_z", 0.0)) * 20 + abs(features.get("liquidation_skew", 0.0)) * 25)
    volatility_risk = clamp(max(0.0, features.get("volatility_shock_z", 0.0)) * 20)
    flow_risk = clamp(abs(features.get("order_flow_imbalance", 0.0)) * 60 + abs(features.get("microprice_edge_bps", 0.0)) * 6)
    venue_risk = clamp(abs(features.get("venue_dislocation_bps", 0.0)) * 3)
    weighted_risk = (
        integrity_risk * 0.18
        + liquidity_risk * 0.18
        + crowding_risk * 0.16
        + liquidation_risk * 0.16
        + volatility_risk * 0.12
        + flow_risk * 0.12
        + venue_risk * 0.08
    )
    safety = clamp(100 - weighted_risk)
    verdict = "CLEAN" if safety >= 75 else "CAUTION" if safety >= 55 else "HIGH_RISK" if safety >= 35 else "VETO"
    reasons: list[str] = []
    reevaluate: list[str] = []
    if liquidation_risk >= 65:
        reasons.append("Liquidation pressure is materially above baseline.")
        reevaluate.append("Wait for liquidation velocity to fall below 1.5x baseline.")
    if liquidity_risk >= 60:
        reasons.append("Visible depth is thin or spread is expanding.")
        reevaluate.append("Wait for 10bps depth to recover and spread to normalize.")
    if crowding_risk >= 60:
        reasons.append("Funding/OI positioning is crowded relative to baseline.")
        reevaluate.append("Wait for OI expansion and funding z-score to cool.")
    if volatility_risk >= 60:
        reasons.append("Realized volatility is in a shock regime.")
        reevaluate.append("Re-size stops only after volatility returns toward session baseline.")
    if venue_risk >= 50:
        reasons.append("Cross-venue price consensus is degraded.")
        reevaluate.append("Wait for venue dislocation to compress below the configured bps threshold.")
    if flow_risk >= 65:
        reasons.append("Aggressive flow and microprice are materially one-sided.")
        reevaluate.append("Wait for flow imbalance to normalize or confirm with stable depth.")
    if not reasons:
        reasons.append("No dominant microstructure hazard is above the current threshold.")
    return SafetyScore(safety, integrity_risk, liquidity_risk, crowding_risk, liquidation_risk, volatility_risk, flow_risk, venue_risk, verdict, reasons, reevaluate)


def tactical_action(score: SafetyScore, *, directional_alignment: float = 0.0) -> tuple[str, float]:
    if score.verdict == "VETO":
        return "SKIP", 0.92
    if score.verdict == "HIGH_RISK":
        return ("DO_NOT_CHASE" if abs(directional_alignment) > 0.45 else "REDUCE_SIZE"), 0.82
    if score.verdict == "CAUTION":
        return ("LIMIT_PREFERRED" if score.liquidity_risk >= 40 else "WATCH"), 0.72
    return "EXECUTION_ACCEPTABLE", 0.68
