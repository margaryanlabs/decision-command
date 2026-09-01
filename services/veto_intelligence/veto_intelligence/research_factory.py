from __future__ import annotations

from dataclasses import dataclass
from math import exp, isfinite
from statistics import mean
from typing import Iterable

from .model_specs import TacticalSpec


@dataclass(frozen=True, slots=True)
class InteractionEvidence:
    feature_a: str
    feature_b: str
    direction: str
    horizon: str
    n: int
    spread_bps: float
    p_value: float


@dataclass(frozen=True, slots=True)
class CostModel:
    taker_fee_bps: float = 5.5
    slippage_bps: float = 1.5
    adverse_selection_bps: float = 1.0

    @property
    def round_trip_bps(self) -> float:
        if any(not isfinite(v) or v < 0 for v in (self.taker_fee_bps, self.slippage_bps, self.adverse_selection_bps)):
            raise ValueError("Research costs must be finite and nonnegative")
        return 2.0 * (self.taker_fee_bps + self.slippage_bps) + self.adverse_selection_bps


@dataclass(frozen=True, slots=True)
class ResearchCandidate:
    version: str
    parent_version: str
    thesis: str
    params: dict[str, float]
    source_features: tuple[str, str]
    evidence_n: int
    gross_edge_bps: float
    net_edge_bps: float
    q_value: float
    status: str
    reasons: tuple[str, ...]


def benjamini_hochberg(p_values: Iterable[float]) -> list[float]:
    values = [float(p) for p in p_values]
    if any(not isfinite(p) or not 0 <= p <= 1 for p in values):
        raise ValueError("P-values must be finite and between zero and one")
    m=len(values)
    if not m:
        return []
    order=sorted(range(m), key=lambda i: values[i])
    q=[1.0]*m
    running=1.0
    for rank_idx in range(m-1,-1,-1):
        i=order[rank_idx]
        rank=rank_idx+1
        running=min(running, values[i]*m/rank)
        q[i]=min(1.0,running)
    return q


def conservative_p_value(spread_bps: float, n: int) -> float:
    """A bounded heuristic significance proxy for candidate discovery only.

    This is not used for production trading decisions. It penalizes small samples
    and weak spreads and is followed by BH false-discovery control.
    """
    if n <= 0:
        return 1.0
    signal=max(0.0,abs(spread_bps))*((n/100.0)**0.5)
    return min(1.0, exp(-signal/4.0))


def purged_embargo_splits(n: int, *, train: int=240, test: int=60, purge: int=10, embargo: int=10) -> list[tuple[range,range]]:
    """Sequential OOS folds with a gap around every test block.

    The train set always ends before the purge window; the next test starts after
    purge. Embargo is applied after test before another fold may use later data.
    """
    if any(isinstance(value, bool) or not isinstance(value, int) for value in (n, train, test, purge, embargo)):
        raise ValueError("Fold sizes must be integers")
    if n < 0 or train <= 0 or test <= 0 or purge < 0 or embargo < 0:
        raise ValueError("Train/test must be positive; sample count and gaps nonnegative")
    out=[]
    cursor=train
    while cursor+purge+test <= n:
        train_end=cursor
        test_start=train_end+purge
        test_end=test_start+test
        out.append((range(train_end-train,train_end),range(test_start,test_end)))
        cursor=test_end+embargo
    return out


def cost_adjusted_edge(gross_edge_bps: float, cost: CostModel) -> float:
    return gross_edge_bps-cost.round_trip_bps


def _candidate_params(parent: TacticalSpec, evidence: InteractionEvidence) -> dict[str,float]:
    params={
        "safety_weight":parent.safety_weight,
        "flow_weight":parent.flow_weight,
        "continuation_weight":parent.continuation_weight,
        "bias_ofi":parent.bias_ofi,
        "bias_micro":parent.bias_micro,
        "bias_depth":parent.bias_depth,
        "bias_liquidation":parent.bias_liquidation,
    }
    pair={evidence.feature_a,evidence.feature_b}
    step=min(.06,max(.015,abs(evidence.spread_bps)/200.0))
    if {"order_flow_imbalance","microprice_edge_bps"} <= pair:
        params["flow_weight"]+=step
        params["safety_weight"]-=step*.6
        params["bias_ofi"]+=step
    elif "liquidity_vacuum_z" in pair or "quote_churn_z" in pair:
        params["safety_weight"]+=step
        params["flow_weight"]-=step*.5
        params["bias_depth"]+=step
    elif "funding_z" in pair or "oi_shock_z" in pair:
        params["continuation_weight"]-=step*.5
        params["safety_weight"]+=step*.5
        params["bias_liquidation"]+=step*.5
    else:
        params["continuation_weight"]+=step*.5
        params["flow_weight"]+=step*.5
        params["safety_weight"]-=step

    total=params["safety_weight"]+params["flow_weight"]+params["continuation_weight"]
    for key in ("safety_weight","flow_weight","continuation_weight"):
        params[key]=round(max(.05,params[key]/total),6)
    for key in ("bias_ofi","bias_micro","bias_depth","bias_liquidation"):
        params[key]=round(min(.75,max(.05,params[key])),6)
    return params


def generate_candidates(parent: TacticalSpec, interactions: list[InteractionEvidence], *, cost: CostModel|None=None, max_candidates: int=3, fdr_alpha: float=.10) -> list[ResearchCandidate]:
    if not isfinite(fdr_alpha) or not 0 < fdr_alpha <= 1:
        raise ValueError("FDR alpha must be finite and in (0, 1]")
    if any(not isfinite(item.spread_bps) or item.n < 0 for item in interactions):
        raise ValueError("Interaction evidence must have finite spread and nonnegative sample size")
    if not interactions or max_candidates <= 0:
        return []
    cost=cost or CostModel()
    pvals=[x.p_value if x.p_value is not None else conservative_p_value(x.spread_bps,x.n) for x in interactions]
    qvals=benjamini_hochberg(pvals)
    ranked=[]
    for ev,q in zip(interactions,qvals):
        gross=max(0.0,ev.spread_bps)
        net=cost_adjusted_edge(gross,cost)
        reasons=[]
        status="RESEARCH_HOLD"
        if ev.n < 250:
            reasons.append("Interaction sample below 250 observations.")
        elif q > fdr_alpha:
            reasons.append(f"Interaction failed FDR control (q={q:.3f}).")
        elif net <= 0:
            reasons.append("Estimated interaction edge does not survive conservative round-trip costs.")
        else:
            status="RESEARCH_ELIGIBLE"
            reasons.append("Interaction survived sample, FDR and transaction-cost gates; manual shadow activation remains required.")
        version=f"research-{parent.version}-{ev.feature_a[:8]}-{ev.feature_b[:8]}-{ev.direction}-{ev.horizon}"
        ranked.append(ResearchCandidate(
            version=version,
            parent_version=parent.version,
            thesis=f"Test {ev.feature_a} × {ev.feature_b} interaction in {ev.direction}/{ev.horizon} without changing execution policy.",
            params=_candidate_params(parent,ev),
            source_features=(ev.feature_a,ev.feature_b),
            evidence_n=ev.n,
            gross_edge_bps=round(gross,6),
            net_edge_bps=round(net,6),
            q_value=round(q,6),
            status=status,
            reasons=tuple(reasons),
        ))
    ranked.sort(key=lambda c:(c.status=="RESEARCH_ELIGIBLE",c.net_edge_bps,c.evidence_n),reverse=True)
    return ranked[:max_candidates]
