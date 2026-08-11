from __future__ import annotations

import math
from dataclasses import dataclass


@dataclass(slots=True)
class AttributionRow:
    feature_name: str
    direction: str
    horizon: str
    n: int
    pearson_r: float | None
    top_bottom_edge_spread_bps: float | None
    status: str


def pearson(xs: list[float], ys: list[float]) -> float | None:
    if len(xs)!=len(ys) or len(xs)<3:
        return None
    mx=sum(xs)/len(xs); my=sum(ys)/len(ys)
    dx=[x-mx for x in xs]; dy=[y-my for y in ys]
    denom=math.sqrt(sum(x*x for x in dx)*sum(y*y for y in dy))
    if denom<=0:
        return None
    return sum(a*b for a,b in zip(dx,dy))/denom


def quartile_edge_spread(xs:list[float], edges:list[float]) -> float | None:
    if len(xs)!=len(edges) or len(xs)<8:
        return None
    pairs=sorted(zip(xs,edges),key=lambda p:p[0])
    q=max(1,len(pairs)//4)
    low=[e for _,e in pairs[:q]]
    high=[e for _,e in pairs[-q:]]
    return sum(high)/len(high)-sum(low)/len(low)


def summarize_attribution(feature_name:str,direction:str,horizon:str,values:list[float],edges:list[float]) -> AttributionRow:
    n=min(len(values),len(edges))
    values=values[:n]; edges=edges[:n]
    r=pearson(values,edges)
    spread=quartile_edge_spread(values,edges)
    if n<30:
        status="INSUFFICIENT"
    elif r is None or spread is None:
        status="UNSTABLE"
    elif abs(r)>=.20 and abs(spread)>=3:
        status="ASSOCIATED"
    else:
        status="WEAK"
    return AttributionRow(feature_name,direction,horizon,n,r,spread,status)
