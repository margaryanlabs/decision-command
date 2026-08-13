from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone
from math import exp


REGIME_MODEL_VERSION = "regime-prob-v1"


@dataclass(slots=True, frozen=True)
class RegimeSnapshot:
    primary: str
    probabilities: dict[str, float]
    evidence: dict[str, float]
    confidence: float
    observed_at: datetime
    model_version: str = REGIME_MODEL_VERSION


def _num(features: dict[str, object], key: str, default: float = 0.0) -> float:
    value = features.get(key, default)
    return float(value) if isinstance(value, (int, float)) else default


def _sigmoid(value: float) -> float:
    value = max(-20.0, min(20.0, value))
    return 1.0 / (1.0 + exp(-value))


def classify_regimes(
    features: dict[str, object], *, observed_at: datetime | None = None
) -> RegimeSnapshot:
    """Return independent regime probabilities rather than one exclusive label.

    The probabilities are calibrated *state scores*, not profit probabilities.
    Multiple regimes can coexist (for example TREND + HIGH_VOLATILITY + CROWDING).
    """
    vol = _num(features, "volatility_shock_z")
    realized = _num(features, "realized_volatility")
    liq_vacuum = _num(features, "liquidity_vacuum_z")
    churn = _num(features, "quote_churn_z")
    funding = abs(_num(features, "funding_z"))
    oi = _num(features, "oi_shock_z")
    ofi = abs(_num(features, "order_flow_imbalance"))
    micro = abs(_num(features, "microprice_edge_bps"))
    trend_strength = _num(features, "trend_strength")
    momentum = abs(_num(features, "momentum"))
    liquidation = _num(features, "liquidation_pressure_z")
    event = max(_num(features, "scheduled_event_risk"), _num(features, "geopolitical_event_risk"))
    integrity = _num(features, "market_integrity_score", 100.0)
    macro = _num(features, "macro_impulse_z")
    dollar = _num(features, "dollar_impulse_z")
    real_yield = _num(features, "real_yield_impulse_z")
    financial_conditions = _num(features, "financial_conditions_z")

    trend_evidence = max(ofi / 0.55, micro / 2.0, trend_strength / 0.65, momentum / 0.04)
    range_evidence = max(0.0, 1.0 - trend_evidence) + max(0.0, 0.8 - abs(vol)) * 0.25
    high_vol_evidence = max(vol / 2.0, realized / 0.75)
    low_vol_evidence = max(0.0, 0.8 - abs(vol)) + max(0.0, 0.25 - realized)
    risk_on_evidence = (macro - dollar - real_yield - financial_conditions) / 4.0
    risk_off_evidence = (-macro + dollar + real_yield + financial_conditions) / 4.0
    expansion_evidence = -liq_vacuum - 0.5 * churn
    contraction_evidence = max(liq_vacuum, churn / 1.5)
    crowding_evidence = max(funding / 2.0, max(0.0, oi) / 2.0)
    deleveraging_evidence = max(liquidation / 2.0, max(0.0, -oi) / 2.0)
    stress_evidence = max((100.0 - integrity) / 35.0, high_vol_evidence, contraction_evidence)

    raw = {
        "TREND": trend_evidence,
        "RANGE_CHOP": range_evidence,
        "HIGH_VOLATILITY": high_vol_evidence,
        "LOW_VOLATILITY": low_vol_evidence,
        "RISK_ON": risk_on_evidence,
        "RISK_OFF": risk_off_evidence,
        "LIQUIDITY_EXPANSION": expansion_evidence,
        "LIQUIDITY_CONTRACTION": contraction_evidence,
        "CROWDING": crowding_evidence,
        "DELEVERAGING": deleveraging_evidence,
        "EVENT_RISK": event * 3.0,
        "STRESS": stress_evidence,
    }
    probabilities = {
        name: round(100.0 * _sigmoid((evidence - 0.75) * 2.2), 1)
        for name, evidence in raw.items()
    }
    primary = max(probabilities, key=probabilities.get)
    ordered = sorted(probabilities.values(), reverse=True)
    separation = ordered[0] - ordered[1] if len(ordered) > 1 else ordered[0]
    coverage = _num(features, "external_context_coverage", 0.0)
    data_quality = _num(features, "data_quality_score", 100.0)
    confidence = max(0.0, min(100.0, 0.45 * data_quality + 0.35 * coverage + 0.20 * separation))
    return RegimeSnapshot(
        primary=primary,
        probabilities=probabilities,
        evidence={name: round(value, 4) for name, value in raw.items()},
        confidence=round(confidence, 1),
        observed_at=observed_at or datetime.now(timezone.utc),
    )


def classify_regime(features: dict[str, float]) -> str:
    """Backward-compatible compact regime used by existing research buckets."""
    vol=max(0.0,float(features.get("volatility_shock_z",0.0) or 0.0))
    liq=max(0.0,float(features.get("liquidity_vacuum_z",0.0) or 0.0))
    churn=max(0.0,float(features.get("quote_churn_z",0.0) or 0.0))
    funding=abs(float(features.get("funding_z",0.0) or 0.0))
    oi=abs(float(features.get("oi_shock_z",0.0) or 0.0))
    ofi=abs(float(features.get("order_flow_imbalance",0.0) or 0.0))
    micro=abs(float(features.get("microprice_edge_bps",0.0) or 0.0))

    if vol>=2.5:
        return "VOLATILITY_SHOCK"
    if liq>=2.0 or churn>=2.5:
        return "LIQUIDITY_STRESS"
    if funding>=2.0 and oi>=2.0:
        return "CROWDED"
    if ofi>=0.35 and micro>=1.0:
        return "FLOW_TREND"
    return "BALANCED"
