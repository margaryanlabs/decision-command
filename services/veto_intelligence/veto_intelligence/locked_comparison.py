from __future__ import annotations

import asyncio
import json
from dataclasses import dataclass
from statistics import mean

from .connection import open_connection
from .model_specs import CHAMPION


@dataclass(frozen=True, slots=True)
class PairedResult:
    horizon: str
    matched_pairs: int
    champion_mean_edge_bps: float | None
    challenger_mean_edge_bps: float | None
    paired_advantage_bps: float | None
    challenger_pair_win_rate: float | None
    status: str
    reasons: tuple[str, ...]


def evaluate_pairs(champion_edges:list[float], challenger_edges:list[float], *, minimum_pairs:int, session_finished:bool) -> PairedResult:
    if len(champion_edges)!=len(challenger_edges):
        raise ValueError("Champion and challenger pair arrays must be aligned.")
    n=len(champion_edges)
    if not n:
        return PairedResult("",0,None,None,None,None,"INSUFFICIENT" if session_finished else "RUNNING",("No matched paired outcomes yet.",))
    champ=mean(champion_edges); challenger=mean(challenger_edges)
    diffs=[b-a for a,b in zip(champion_edges,challenger_edges)]
    advantage=mean(diffs)
    win_rate=sum(1 for d in diffs if d>0)/n
    reasons=[]
    if n<minimum_pairs:
        reasons.append(f"Matched paired sample below locked minimum {minimum_pairs}.")
        status="INSUFFICIENT" if session_finished else "RUNNING"
    elif advantage<1.5:
        reasons.append("Paired challenger advantage is below 1.5 bps.")
        status="HOLD"
    elif win_rate<.55:
        reasons.append("Challenger beats champion on fewer than 55% of matched events.")
        status="HOLD"
    else:
        reasons.append("Challenger passed locked paired edge and win-rate thresholds; manual review remains required.")
        status="CONTENDER"
    return PairedResult("",n,champ,challenger,advantage,win_rate,status,tuple(reasons))


async def recompute_comparison_session(dsn:str, session_id:str) -> dict:
    conn=await open_connection(dsn)
    try:
        session=await conn.fetchrow("select * from veto.comparison_sessions where id=$1::uuid",session_id)
        if not session:
            raise ValueError("Comparison session not found")
        now=await conn.fetchval("select now()")
        finished=now>=session["ends_at"]
        horizon_results=[]
        for horizon in session["locked_horizons"]:
            rows=await conn.fetch(
                """
                select oc.directional_edge_bps as champion_edge, ox.directional_edge_bps as challenger_edge
                from veto.signal_observations c
                join veto.signal_observations x
                  on x.symbol=c.symbol
                 and date_trunc('second',x.created_at)=date_trunc('second',c.created_at)
                 and x.model_version=$2
                 and x.signal_type='tactical_shadow'
                join veto.signal_outcomes oc on oc.signal_id=c.id and oc.horizon=$5
                join veto.signal_outcomes ox on ox.signal_id=x.id and ox.horizon=oc.horizon
                where c.model_version=$1 and c.signal_type='tactical_shadow'
                  and c.direction in ('long','short') and x.direction in ('long','short')
                  and c.created_at >= $3 and c.created_at <= least($4,now())
                  and oc.directional_edge_bps is not null and ox.directional_edge_bps is not null
                order by c.created_at
                """,
                session["champion_version"],session["challenger_version"],session["starts_at"],session["ends_at"],horizon,
            )
            champion=[float(r["champion_edge"]) for r in rows]
            challenger=[float(r["challenger_edge"]) for r in rows]
            result=evaluate_pairs(champion,challenger,minimum_pairs=int(session["minimum_pairs"]),session_finished=finished)
            result=PairedResult(horizon,result.matched_pairs,result.champion_mean_edge_bps,result.challenger_mean_edge_bps,result.paired_advantage_bps,result.challenger_pair_win_rate,result.status,result.reasons)
            horizon_results.append(result)
            await conn.execute(
                """insert into veto.comparison_results(session_id,horizon,computed_at,matched_pairs,champion_mean_edge_bps,challenger_mean_edge_bps,paired_advantage_bps,challenger_pair_win_rate,status,reasons)
                values($1::uuid,$2,now(),$3,$4,$5,$6,$7,$8,$9::jsonb)
                on conflict(session_id,horizon) do update set computed_at=excluded.computed_at,matched_pairs=excluded.matched_pairs,champion_mean_edge_bps=excluded.champion_mean_edge_bps,challenger_mean_edge_bps=excluded.challenger_mean_edge_bps,paired_advantage_bps=excluded.paired_advantage_bps,challenger_pair_win_rate=excluded.challenger_pair_win_rate,status=excluded.status,reasons=excluded.reasons""",
                session_id,horizon,result.matched_pairs,result.champion_mean_edge_bps,result.challenger_mean_edge_bps,result.paired_advantage_bps,result.challenger_pair_win_rate,result.status,json.dumps(result.reasons),
            )
        if finished:
            statuses=[r.status for r in horizon_results]
            new_status="READY_FOR_REVIEW" if statuses and all(s=="CONTENDER" for s in statuses) else "INSUFFICIENT"
            await conn.execute("update veto.comparison_sessions set status=$2 where id=$1::uuid and status='RUNNING'",session_id,new_status)
        return {"session_id":session_id,"finished":finished,"results":[r.__dict__ if hasattr(r,'__dict__') else {"horizon":r.horizon,"matched_pairs":r.matched_pairs,"paired_advantage_bps":r.paired_advantage_bps,"challenger_pair_win_rate":r.challenger_pair_win_rate,"status":r.status,"reasons":r.reasons} for r in horizon_results]}
    finally:
        await conn.close()


async def comparison_loop(dsn:str, interval_seconds:int=60):
    while True:
        try:
            conn=await open_connection(dsn)
            try:
                ids=[str(r["id"]) for r in await conn.fetch("select id from veto.comparison_sessions where status='RUNNING'")]
            finally:
                await conn.close()
            for session_id in ids:
                await recompute_comparison_session(dsn,session_id)
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            print(f"locked-comparison error: {exc}")
        await asyncio.sleep(interval_seconds)


async def open_session(dsn:str, review_id:str, actor:str, duration_hours:int=168) -> str:
    if not actor.strip():
        raise ValueError("Actor required.")
    if duration_hours<24 or duration_hours>720:
        raise ValueError("Duration must be 24..720 hours.")
    conn=await open_connection(dsn)
    try:
        value=await conn.fetchval("select veto.open_locked_comparison($1::uuid,$2,$3,$4)",review_id,CHAMPION.version,actor.strip(),duration_hours)
        return str(value)
    finally:
        await conn.close()
