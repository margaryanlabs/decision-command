from __future__ import annotations

import asyncio
from datetime import datetime, timedelta, timezone
from statistics import mean, pstdev

import asyncpg

from .intelligence_outcome_repository import persist_unknown_unknown_lead
from .unknown_unknown import FeatureBaseline, hunt_unknown_unknowns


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


def _number(value:object)->float|None:
    if value is None or isinstance(value,bool):
        return None
    try:return float(value)
    except (TypeError,ValueError):return None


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
        # Reliability grows with usable history but is capped below 1 until the
        # baseline has a few hundred observations.
        reliability=min(0.98,0.55+0.43*min(1.0,len(values)/240.0))
        baselines[feature]=FeatureBaseline(
            feature=feature,
            mean=mean(values),
            std=sigma,
            reliability=reliability,
            family=family,
        )
    return current_features,baselines


async def scan_unknown_unknowns(
    pool:asyncpg.Pool,
    symbols:tuple[str,...],
    *,
    history_limit:int=241,
    minimum_history:int=60,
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
            if not baselines:
                continue
            lead=hunt_unknown_unknowns(current,baselines)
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
