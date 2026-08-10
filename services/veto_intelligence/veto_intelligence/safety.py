from __future__ import annotations
from dataclasses import dataclass

def clamp(v:float,lo:float=0.0,hi:float=100.0)->float:return max(lo,min(hi,v))
@dataclass(slots=True)
class SafetyScore:
    safety_score:float;integrity_risk:float;liquidity_risk:float;crowding_risk:float;liquidation_risk:float;volatility_risk:float;flow_risk:float;venue_risk:float;verdict:str;reasons:list[str];reevaluate_when:list[str]

def score_market(f:dict[str,float])->SafetyScore:
    churn=max(0.0,f.get("quote_churn_z",0.0)); divergence=f.get("cvd_price_divergence",0.0)
    integrity_risk=clamp(100-f.get("market_integrity_score",100)+churn*7)
    liquidity_risk=clamp(max(0.0,f.get("liquidity_vacuum_z",0.0))*22+f.get("spread_bps",0.0)*3+churn*5)
    crowding_risk=clamp(f.get("crowding_score",0.0))
    liquidation_risk=clamp(max(0.0,f.get("liquidation_pressure_z",0.0))*20+abs(f.get("liquidation_skew",0.0))*25)
    volatility_risk=clamp(max(0.0,f.get("volatility_shock_z",0.0))*20)
    flow_risk=clamp(abs(f.get("order_flow_imbalance",0.0))*52+abs(f.get("microprice_edge_bps",0.0))*5+divergence*28)
    venue_risk=clamp(abs(f.get("venue_dislocation_bps",0.0))*3)
    risk=integrity_risk*.18+liquidity_risk*.18+crowding_risk*.16+liquidation_risk*.16+volatility_risk*.12+flow_risk*.12+venue_risk*.08
    safety=clamp(100-risk);verdict="CLEAN" if safety>=75 else "CAUTION" if safety>=55 else "HIGH_RISK" if safety>=35 else "VETO"
    reasons=[];reevaluate=[]
    if liquidation_risk>=65:reasons.append("Liquidation pressure is materially above baseline.");reevaluate.append("Wait for liquidation velocity to fall below 1.5x baseline.")
    if liquidity_risk>=60:reasons.append("Visible depth is thin, unstable or spread is expanding.");reevaluate.append("Wait for 10bps depth and quote stability to recover.")
    if churn>=2.0:reasons.append("Order-book depth is changing unusually fast; displayed liquidity is less reliable.");reevaluate.append("Wait for quote churn to return inside the normal session range.")
    if crowding_risk>=60:reasons.append("Funding/OI positioning is crowded relative to baseline.");reevaluate.append("Wait for OI expansion and funding z-score to cool.")
    if volatility_risk>=60:reasons.append("Realized volatility is in a shock regime.");reevaluate.append("Wait for volatility to return toward session baseline before using normal stops.")
    if venue_risk>=50:reasons.append("Cross-venue price consensus is degraded.");reevaluate.append("Wait for venue dislocation to compress below the configured bps threshold.")
    if divergence>=.5:reasons.append("Price and aggressive order flow are diverging; continuation quality is weaker.");reevaluate.append("Wait for price and flow to realign or for the move to fail cleanly.")
    elif flow_risk>=65:reasons.append("Aggressive flow and microprice are materially one-sided.");reevaluate.append("Wait for flow imbalance to normalize or confirm with stable depth.")
    if not reasons:reasons.append("No dominant microstructure hazard is above the current threshold.")
    return SafetyScore(safety,integrity_risk,liquidity_risk,crowding_risk,liquidation_risk,volatility_risk,flow_risk,venue_risk,verdict,reasons,reevaluate)

def tactical_action(score:SafetyScore,*,directional_alignment:float=0.0)->tuple[str,float]:
    if score.verdict=="VETO":return "SKIP",.92
    if score.verdict=="HIGH_RISK":return ("DO_NOT_CHASE" if abs(directional_alignment)>.45 else "REDUCE_SIZE"),.82
    if score.verdict=="CAUTION":return ("LIMIT_PREFERRED" if score.liquidity_risk>=40 else "WATCH"),.72
    return "EXECUTION_ACCEPTABLE",.68
