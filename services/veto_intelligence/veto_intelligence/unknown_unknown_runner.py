from __future__ import annotations

import asyncio
from datetime import datetime, timedelta, timezone
from math import sqrt
from statistics import mean, pstdev

import asyncpg

from .intelligence_outcome_repository import persist_unknown_unknown_lead
from .unknown_unknown import FeatureBaseline, RelationshipBaseline, hunt_unknown_unknowns


FEATURE_FAMILIES={
    "order_flow_imbalance":"spot",
    "depth_imbalance":"liquidity",
    "microprice_edge_bps":"spot",
    "funding_z":"derivatives",
    "oi_shock_z":"derivatives",
    "liquidation_pressure_z":"derivatives",
    "liquidity_vacuum_z":"liquidity",
    "venue_dislocation_bps":"cross_venue",
    "volatility_shock_z":"volatility",
}

# Relationships are hypotheses about historically observed co-movement, not
# causal claims. The hunter only flags a break when the historical relationship
# was itself sufficiently stable/reliable.
RELATIONSHIP_PAIRS=(
    ("order_flow_imbalance","funding_z"),
    ("order_flow_imbalance","oi_shock_z"),
    ("depth_imbalance","microprice_edge_bps"),
    ("oi_shock_z","liquidation_pressure_z"),
    ("liquidity_vacuum_z","volatility_shock_z"),
    ("venue_dislocation_bps","liquidity_vacuum_z"),
)


def _number(value:object)->float|None:
    if value is None or isinstance(value,bool):
        return None
    try:return float(value)
    except (TypeError,ValueError):return None


def _pearson(xs:list[float],ys:list[float])->float|None:
    if len(xs)!=len(ys) or len(xs)<3:
        return None
    mx=mean(xs);my=mean(ys)
    dx=[x-mx for x in xs];dy=[y-my for y in ys]
    vx=sum(value*value for value in dx);vy=sum(value*value for value in dy)
    if vx<=1e-12 or vy<=1e-12:
        return None
    value=sum(a*b for a,b in zip(dx,dy))/sqrt(vx*vy)
    return max(-1.0,min(1.0,value))


async def _history(connection:asyncpg.Connection,symbol:str,limit:int)->list[dict[str,object]]:
    rows=await connection.fetch(
        """select event_ts,order_flow_imbalance,depth_imbalance,microprice_edge_bps,
                  funding_z,oi_shock_z,liquidation_pressure_z,liquidity_vacuum_z,
                  venue_dislocation_bps,volatility_shock_z
           from veto.feature_snapshots
           where upper(symbol)=upper($1)
           order by event_ts desc
           limit $2""",
        symbol,limit,
    )
    return [dict(row) for row in rows]


def _build_baselines(rows:list[dict[str,object]],minimum_history:int)->tuple[dict[str,float],dict[str,FeatureBaseline]]:
    if len(rows)<minimum_history+1:
        return {},{}
    current=rows[0]
    history=rows[1:]
    current_features:dict[str,float]={}
    baselines:dict[str,FeatureBaseline]={}
    for feature,family in FEATURE_FAMILIES.items():
        current_value=_number(current.get(feature))
        values=[value for row in history if (value:=_number(row.get(feature))) is not None]
        if current_value is None or len(values)<minimum_history:
            continue
        sigma=pstdev(values)
        if sigma<=1e-12:
            continue
        current_features[feature]=current_value
        reliability=min(0.98,0.55+0.43*min(1.0,len(values)/240.0))
        baselines[feature]=FeatureBaseline(
            feature=feature,
            mean=mean(values),
            std=sigma,
            reliability=reliability,
            family=family,
        )
    return current_features,baselines


def _paired_values(rows:list[dict[str,object]],left:str,right:str)->tuple[list[float],list[float]]:
    xs:list[float]=[];ys:list[float]=[]
    # Restore chronological order so a recent window has the expected meaning.
    for row in reversed(rows):
        x=_number(row.get(left));y=_number(row.get(right))
        if x is None or y is None:
            continue
        xs.append(x);ys.append(y)
    return xs,ys


def _build_relationships(
    rows:list[dict[str,object]],
    *,
    recent_points:int=24,
    minimum_baseline_points:int=60,
)->tuple[RelationshipBaseline,...]:
    relationships:list[RelationshipBaseline]=[]
    for left,right in RELATIONSHIP_PAIRS:
        xs,ys=_paired_values(rows,left,right)
        if len(xs)<minimum_baseline_points+recent_points:
            continue
        baseline_x=xs[:-recent_points];baseline_y=ys[:-recent_points]
        recent_x=xs[-recent_points:];recent_y=ys[-recent_points:]
        expected=_pearson(baseline_x,baseline_y);current=_pearson(recent_x,recent_y)
        if expected is None or current is None:
            continue
        # A near-zero historical correlation is not a stable relationship worth
        # declaring "broken". Reliability grows with history and relationship strength.
        history_reliability=min(1.0,len(baseline_x)/180.0)
        strength_reliability=min(1.0,abs(expected)/0.65)
        reliability=min(0.98,history_reliability*strength_reliability)
        if abs(expected)<0.30 or reliability<0.50:
            continue
        relationships.append(RelationshipBaseline(
            left=left,
            right=right,
            expected_correlation=round(expected,4),
            current_correlation=round(current,4),
            reliability=round(reliability,4),
        ))
    return tuple(relationships)


async def scan_unknown_unknowns(
    pool:asyncpg.Pool,
    symbols:tuple[str,...],
    *,
    history_limit:int=361,
    minimum_history:int=60,
    relationship_recent_points:int=24,
    relationship_minimum_baseline_points:int=60,
    minimum_persist_score:float=0.30,
    throttle_seconds:int=900,
)->int:
    now=datetime.now(timezone.utc)
    persisted=0
    async with pool.acquire() as conn:
        for symbol in symbols:
            recent=await conn.fetchval(
                """select max(observed_at) from veto.unknown_unknown_leads
                   where upper(target)=upper($1)""",symbol,
            )
            if recent is not None and recent>=now-timedelta(seconds=throttle_seconds):
                continue
            rows=await _history(conn,symbol,history_limit)
            if not rows:
                continue
            current,baselines=_build_baselines(rows,minimum_history)
            relationships=_build_relationships(
                rows,
                recent_points=relationship_recent_points,
                minimum_baseline_points=relationship_minimum_baseline_points,
            )
            if not baselines and not relationships:
                continue
            lead=hunt_unknown_unknowns(current,baselines,relationships)
            if lead.score<minimum_persist_score or not lead.reasons:
                continue
            observed_at=rows[0]["event_ts"]
            if observed_at is None:
                continue
            await persist_unknown_unknown_lead(
                conn,
                target=symbol,
                observed_at=observed_at,
                lead=lead,
            )
            persisted+=1
    return persisted


async def unknown_unknown_loop(
    pool:asyncpg.Pool,
    symbols:tuple[str,...],
    *,
    interval_seconds:int=60,
)->None:
    while True:
        try:
            await scan_unknown_unknowns(pool,symbols)
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            print(f"unknown-unknown hunter error: {exc}")
        await asyncio.sleep(interval_seconds)
