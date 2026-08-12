from __future__ import annotations

import asyncio
import json
from dataclasses import dataclass
from statistics import mean

from .connection import open_connection


@dataclass(frozen=True, slots=True)
class ReviewPack:
    shadow_version: str
    status: str
    recommendation: str
    observations: int
    mean_oos_edge_bps: float | None
    hit_rate: float | None
    wilson_low: float | None
    walk_forward_edge_bps: float | None
    walk_forward_hit_rate: float | None
    median_mfe_bps: float | None
    median_mae_bps: float | None
    decay_status: str | None
    stable_regimes: int
    reasons: tuple[str, ...]


def recommend_review(*, observations:int, mean_edge:float|None, hit_rate:float|None, wilson_low:float|None, walk_forward_edge:float|None, decay_status:str|None, stable_regimes:int) -> tuple[str, tuple[str,...]]:
    reasons=[]
    if observations < 150:
        reasons.append("Evidence sample remains below 150 observations.")
        return "HOLD_REVIEW", tuple(reasons)
    if mean_edge is not None and mean_edge <= 0:
        reasons.append("Best observed out-of-sample edge is non-positive.")
    if walk_forward_edge is not None and walk_forward_edge <= 0:
        reasons.append("Walk-forward out-of-sample edge is non-positive.")
    if decay_status in {"DECAY","MATERIAL_DECAY"}:
        reasons.append("Recent edge decay is material.")
    if reasons:
        return "RETIRE_REVIEW", tuple(reasons)
    mature = observations >= 300 and (hit_rate or 0) >= .55 and (wilson_low or 0) >= .52 and (mean_edge or 0) > 0 and (walk_forward_edge or 0) > 0 and stable_regimes >= 2
    if mature:
        return "PROMOTION_REVIEW", ("Shadow evidence passed maturity, OOS, walk-forward and regime-stability gates. Manual promotion review is required.",)
    if (mean_edge or 0) > 0:
        return "EXTEND_REVIEW", ("Evidence remains positive but is not mature enough for promotion review. Manual extension may be considered.",)
    return "HOLD_REVIEW", ("Evidence is inconclusive; do not promote or retire automatically.",)


async def generate_review_pack(dsn:str, shadow_version:str) -> ReviewPack:
    conn=await open_connection(dsn)
    try:
        enrollment=await conn.fetchrow("select status from veto.shadow_enrollments where shadow_version=$1",shadow_version)
        if not enrollment:
            raise ValueError("Shadow enrollment not found")
        gov=await conn.fetchrow("select total_observations,best_hit_rate,best_wilson_low,best_mean_edge_bps from public.veto_model_governance_latest where model_version=$1",shadow_version)
        vals=await conn.fetch("select walk_forward_mean_edge_bps,walk_forward_hit_rate,median_mfe_bps,median_mae_bps,decay_status from veto.validation_summaries where model_version=$1",shadow_version)
        regimes=await conn.fetchval("select count(distinct regime) from veto.regime_calibration_summaries where model_version=$1 and n>=50 and coalesce(mean_edge_bps,0)>0 and coalesce(hit_rate,0)>=.52",shadow_version) or 0
        observations=int(gov["total_observations"] if gov else 0)
        mean_edge=float(gov["best_mean_edge_bps"]) if gov and gov["best_mean_edge_bps"] is not None else None
        hit=float(gov["best_hit_rate"]) if gov and gov["best_hit_rate"] is not None else None
        wilson=float(gov["best_wilson_low"]) if gov and gov["best_wilson_low"] is not None else None
        wf_edges=[float(r["walk_forward_mean_edge_bps"]) for r in vals if r["walk_forward_mean_edge_bps"] is not None]
        wf_hits=[float(r["walk_forward_hit_rate"]) for r in vals if r["walk_forward_hit_rate"] is not None]
        mfes=[float(r["median_mfe_bps"]) for r in vals if r["median_mfe_bps"] is not None]
        maes=[float(r["median_mae_bps"]) for r in vals if r["median_mae_bps"] is not None]
        decay_values=[str(r["decay_status"]) for r in vals if r["decay_status"]]
        decay="MATERIAL_DECAY" if any(x in {"DECAY","MATERIAL_DECAY"} for x in decay_values) else (decay_values[0] if decay_values else None)
        wf_edge=mean(wf_edges) if wf_edges else None
        wf_hit=mean(wf_hits) if wf_hits else None
        recommendation,reasons=recommend_review(observations=observations,mean_edge=mean_edge,hit_rate=hit,wilson_low=wilson,walk_forward_edge=wf_edge,decay_status=decay,stable_regimes=int(regimes))
        pack=ReviewPack(shadow_version,str(enrollment["status"]),recommendation,observations,mean_edge,hit,wilson,wf_edge,wf_hit,mean(mfes) if mfes else None,mean(maes) if maes else None,decay,int(regimes),reasons)
        await conn.execute(
            """insert into veto.shadow_review_packs(shadow_version,generated_at,status,recommendation,observations,mean_oos_edge_bps,hit_rate,wilson_low,walk_forward_edge_bps,walk_forward_hit_rate,median_mfe_bps,median_mae_bps,decay_status,stable_regimes,reasons)
            values($1,now(),$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14::jsonb)
            on conflict(shadow_version) do update set generated_at=excluded.generated_at,status=excluded.status,recommendation=excluded.recommendation,observations=excluded.observations,mean_oos_edge_bps=excluded.mean_oos_edge_bps,hit_rate=excluded.hit_rate,wilson_low=excluded.wilson_low,walk_forward_edge_bps=excluded.walk_forward_edge_bps,walk_forward_hit_rate=excluded.walk_forward_hit_rate,median_mfe_bps=excluded.median_mfe_bps,median_mae_bps=excluded.median_mae_bps,decay_status=excluded.decay_status,stable_regimes=excluded.stable_regimes,reasons=excluded.reasons""",
            pack.shadow_version,pack.status,pack.recommendation,pack.observations,pack.mean_oos_edge_bps,pack.hit_rate,pack.wilson_low,pack.walk_forward_edge_bps,pack.walk_forward_hit_rate,pack.median_mfe_bps,pack.median_mae_bps,pack.decay_status,pack.stable_regimes,json.dumps(pack.reasons),
        )
        return pack
    finally:
        await conn.close()


async def review_pack_loop(dsn:str, interval_seconds:int=180):
    while True:
        try:
            conn=await open_connection(dsn)
            try:
                versions=[r["shadow_version"] for r in await conn.fetch("select shadow_version from veto.shadow_enrollments where status in ('PAUSED','RETIRED')")]
            finally:
                await conn.close()
            for version in versions:
                await generate_review_pack(dsn,version)
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            print(f"review-pack error: {exc}")
        await asyncio.sleep(interval_seconds)
