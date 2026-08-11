from __future__ import annotations


def classify_regime(features: dict[str, float]) -> str:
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
