from __future__ import annotations

from dataclasses import dataclass
from statistics import mean, median
from typing import Iterable, Sequence

@dataclass(slots=True)
class ExcursionStats:
    mfe_bps: float
    mae_bps: float
    terminal_edge_bps: float

@dataclass(slots=True)
class WalkForwardFold:
    train_start: int
    train_end: int
    test_start: int
    test_end: int
    train_mean_edge_bps: float | None
    test_mean_edge_bps: float | None
    test_hit_rate: float | None

@dataclass(slots=True)
class DecayState:
    status: str
    recent_mean_edge_bps: float | None
    prior_mean_edge_bps: float | None
    retention_ratio: float | None
    reason: str


def path_excursion(entry_price: float, path_prices: Sequence[float], direction: str) -> ExcursionStats:
    if entry_price <= 0 or not path_prices:
        raise ValueError("entry_price and path_prices must be positive/non-empty")
    moves = [(p-entry_price)/entry_price*10_000.0 for p in path_prices]
    if direction == "short":
        moves = [-x for x in moves]
    elif direction != "long":
        raise ValueError("direction must be long or short")
    return ExcursionStats(mfe_bps=max(moves), mae_bps=min(moves), terminal_edge_bps=moves[-1])


def rolling_walk_forward(edges: Sequence[float], hits: Sequence[bool], *, train_size: int = 120, test_size: int = 40) -> list[WalkForwardFold]:
    if len(edges) != len(hits):
        raise ValueError("edges/hits length mismatch")
    folds: list[WalkForwardFold] = []
    start = 0
    while start + train_size + test_size <= len(edges):
        train = list(edges[start:start+train_size]); test = list(edges[start+train_size:start+train_size+test_size]); th = list(hits[start+train_size:start+train_size+test_size])
        folds.append(WalkForwardFold(
            train_start=start, train_end=start+train_size,
            test_start=start+train_size, test_end=start+train_size+test_size,
            train_mean_edge_bps=mean(train) if train else None,
            test_mean_edge_bps=mean(test) if test else None,
            test_hit_rate=sum(1 for x in th if x)/len(th) if th else None,
        ))
        start += test_size
    return folds


def detect_edge_decay(edges: Sequence[float], *, window: int = 80, min_prior_edge_bps: float = 2.0, decay_ratio: float = .45) -> DecayState:
    if len(edges) < window * 2:
        return DecayState("INSUFFICIENT", None, None, None, "Need at least two complete windows.")
    prior = list(edges[-window*2:-window]); recent = list(edges[-window:])
    prior_mean, recent_mean = mean(prior), mean(recent)
    if abs(prior_mean) < 1e-9:
        return DecayState("STABLE", recent_mean, prior_mean, None, "Prior edge near zero; no decay claim.")
    retention = recent_mean / prior_mean
    if prior_mean >= min_prior_edge_bps and (recent_mean <= 0 or retention < decay_ratio):
        return DecayState("DECAY", recent_mean, prior_mean, retention, "Recent edge retained less than configured fraction of prior edge.")
    return DecayState("STABLE", recent_mean, prior_mean, retention, "No material decay detected.")


def interaction_spread(rows: Iterable[tuple[float,float,float]], *, quantile: float = .25) -> dict[str, float | int | None]:
    data = [(a,b,e) for a,b,e in rows if a is not None and b is not None and e is not None]
    n = len(data)
    if n < 40:
        return {"n":n,"high_high_edge_bps":None,"low_low_edge_bps":None,"spread_bps":None}
    a_sorted = sorted(x[0] for x in data); b_sorted = sorted(x[1] for x in data)
    lo_i=max(0,int((n-1)*quantile)); hi_i=min(n-1,int((n-1)*(1-quantile)))
    alo,ahi=a_sorted[lo_i],a_sorted[hi_i]; blo,bhi=b_sorted[lo_i],b_sorted[hi_i]
    hh=[e for a,b,e in data if a>=ahi and b>=bhi]; ll=[e for a,b,e in data if a<=alo and b<=blo]
    hh_mean=mean(hh) if hh else None; ll_mean=mean(ll) if ll else None
    return {"n":n,"high_high_edge_bps":hh_mean,"low_low_edge_bps":ll_mean,"spread_bps":(hh_mean-ll_mean) if hh_mean is not None and ll_mean is not None else None}
