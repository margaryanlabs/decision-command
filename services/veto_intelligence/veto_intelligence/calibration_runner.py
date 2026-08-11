from __future__ import annotations

import asyncio
import json
import os
from collections import defaultdict

import asyncpg

from .attribution import summarize_attribution
from .calibration import as_payload, summarize_group
from .promotion import evaluate_promotion

FEATURES=("order_flow_imbalance","microprice_edge_bps","depth_imbalance","cvd_price_divergence","venue_dislocation_bps","funding_z","oi_shock_z","liquidity_vacuum_z","quote_churn_z","volatility_shock_z")


async def recompute_calibration(dsn: str, *, model_version: str = "tactical-v0.1") -> dict:
    conn = await asyncpg.connect(dsn)
    try:
        rows = await conn.fetch(
            """
            select s.action,s.direction,s.evidence,o.horizon,
                   o.abs_move_bps,o.directional_edge_bps,o.direction_correct
            from veto.signal_observations s
            join veto.signal_outcomes o on o.signal_id=s.id
            where s.model_version=$1
            order by s.action,s.direction,o.horizon,o.observed_at
            """,
            model_version,
        )
        groups: dict[tuple[str,str,str], dict[str,list]] = defaultdict(lambda: {"edges":[],"abs":[],"correct":[]})
        regime_groups: dict[tuple[str,str,str,str], dict[str,list]] = defaultdict(lambda: {"edges":[],"abs":[],"correct":[]})
        feature_groups: dict[tuple[str,str,str], dict[str,list]] = defaultdict(lambda: {"values":[],"edges":[]})
        for r in rows:
            direction=r["direction"] or "neutral"
            evidence=r["evidence"] or {}
            if isinstance(evidence,str):
                try:evidence=json.loads(evidence)
                except Exception:evidence={}
            regime=str(evidence.get("regime") or "UNKNOWN")
            features=evidence.get("features") or {}
            key=(r["action"],direction,r["horizon"])
            groups[key]["edges"].append(r["directional_edge_bps"])
            groups[key]["abs"].append(r["abs_move_bps"])
            groups[key]["correct"].append(r["direction_correct"])
            rkey=(regime,r["action"],direction,r["horizon"])
            regime_groups[rkey]["edges"].append(r["directional_edge_bps"])
            regime_groups[rkey]["abs"].append(r["abs_move_bps"])
            regime_groups[rkey]["correct"].append(r["direction_correct"])
            if direction in {"long","short"} and r["directional_edge_bps"] is not None:
                for name in FEATURES:
                    value=features.get(name)
                    if isinstance(value,(int,float)):
                        fkey=(name,direction,r["horizon"])
                        feature_groups[fkey]["values"].append(float(value))
                        feature_groups[fkey]["edges"].append(float(r["directional_edge_bps"]))

        payload=[]; regime_payload=[]; attribution_payload=[]
        async with conn.transaction():
            for (action,direction,horizon), vals in groups.items():
                row=summarize_group(action=action,direction=direction,horizon=horizon,edges=vals["edges"],abs_moves=vals["abs"],correctness=vals["correct"])
                p=as_payload(row); payload.append(p)
                await conn.execute(
                    """insert into veto.calibration_summaries(model_version,action,direction,horizon,computed_at,n,wins,hit_rate,wilson_low,wilson_high,mean_edge_bps,median_edge_bps,p10_edge_bps,mean_abs_move_bps,status,eligible_for_review)
                    values($1,$2,$3,$4,now(),$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
                    on conflict(model_version,action,direction,horizon) do update set computed_at=excluded.computed_at,n=excluded.n,wins=excluded.wins,hit_rate=excluded.hit_rate,wilson_low=excluded.wilson_low,wilson_high=excluded.wilson_high,mean_edge_bps=excluded.mean_edge_bps,median_edge_bps=excluded.median_edge_bps,p10_edge_bps=excluded.p10_edge_bps,mean_abs_move_bps=excluded.mean_abs_move_bps,status=excluded.status,eligible_for_review=excluded.eligible_for_review""",
                    model_version,action,direction,horizon,row.n,row.wins,row.hit_rate,row.wilson_low,row.wilson_high,row.mean_edge_bps,row.median_edge_bps,row.p10_edge_bps,row.mean_abs_move_bps,row.status,row.eligible_for_review,
                )

            for (regime,action,direction,horizon), vals in regime_groups.items():
                row=summarize_group(action=action,direction=direction,horizon=horizon,edges=vals["edges"],abs_moves=vals["abs"],correctness=vals["correct"])
                regime_payload.append({"regime":regime,**as_payload(row)})
                await conn.execute(
                    """insert into veto.regime_calibration_summaries(model_version,regime,action,direction,horizon,computed_at,n,hit_rate,wilson_low,mean_edge_bps,p10_edge_bps,status)
                    values($1,$2,$3,$4,$5,now(),$6,$7,$8,$9,$10,$11)
                    on conflict(model_version,regime,action,direction,horizon) do update set computed_at=excluded.computed_at,n=excluded.n,hit_rate=excluded.hit_rate,wilson_low=excluded.wilson_low,mean_edge_bps=excluded.mean_edge_bps,p10_edge_bps=excluded.p10_edge_bps,status=excluded.status""",
                    model_version,regime,action,direction,horizon,row.n,row.hit_rate,row.wilson_low,row.mean_edge_bps,row.p10_edge_bps,row.status,
                )

            for (name,direction,horizon), vals in feature_groups.items():
                row=summarize_attribution(name,direction,horizon,vals["values"],vals["edges"])
                attribution_payload.append({"feature_name":row.feature_name,"direction":row.direction,"horizon":row.horizon,"n":row.n,"pearson_r":row.pearson_r,"top_bottom_edge_spread_bps":row.top_bottom_edge_spread_bps,"status":row.status})
                await conn.execute(
                    """insert into veto.feature_attribution_summaries(model_version,feature_name,direction,horizon,computed_at,n,pearson_r,top_bottom_edge_spread_bps,status)
                    values($1,$2,$3,$4,now(),$5,$6,$7,$8)
                    on conflict(model_version,feature_name,direction,horizon) do update set computed_at=excluded.computed_at,n=excluded.n,pearson_r=excluded.pearson_r,top_bottom_edge_spread_bps=excluded.top_bottom_edge_spread_bps,status=excluded.status""",
                    model_version,row.feature_name,row.direction,row.horizon,row.n,row.pearson_r,row.top_bottom_edge_spread_bps,row.status,
                )

            promotion=evaluate_promotion(payload)
            model_status=await conn.fetchval("select status from veto.model_versions where version=$1",model_version) or "shadow"
            eligible=[g for g in payload if g["eligible_for_review"]]
            best=max(eligible or payload,key=lambda g:((g.get("wilson_low") or 0),(g.get("mean_edge_bps") or -1e9),g.get("n") or 0),default=None)
            best_regime=max(regime_payload,key=lambda g:((g.get("wilson_low") or 0),(g.get("mean_edge_bps") or -1e9),g.get("n") or 0),default=None)
            total_observations=sum(int(g.get("n") or 0) for g in payload)
            await conn.execute(
                """insert into public.veto_model_governance_latest(model_version,computed_at,model_status,review_status,total_groups,eligible_groups,total_observations,best_horizon,best_direction,best_action,best_hit_rate,best_wilson_low,best_mean_edge_bps,best_regime,reasons)
                values($1,now(),$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14::jsonb)
                on conflict(model_version) do update set computed_at=excluded.computed_at,model_status=excluded.model_status,review_status=excluded.review_status,total_groups=excluded.total_groups,eligible_groups=excluded.eligible_groups,total_observations=excluded.total_observations,best_horizon=excluded.best_horizon,best_direction=excluded.best_direction,best_action=excluded.best_action,best_hit_rate=excluded.best_hit_rate,best_wilson_low=excluded.best_wilson_low,best_mean_edge_bps=excluded.best_mean_edge_bps,best_regime=excluded.best_regime,reasons=excluded.reasons""",
                model_version,model_status,promotion.status,len(payload),len(eligible),total_observations,best.get("horizon") if best else None,best.get("direction") if best else None,best.get("action") if best else None,best.get("hit_rate") if best else None,best.get("wilson_low") if best else None,best.get("mean_edge_bps") if best else None,best_regime.get("regime") if best_regime else None,json.dumps(promotion.reasons),
            )
        return {"model_version":model_version,"groups":payload,"regimes":regime_payload,"attribution":attribution_payload,"promotion":{"status":promotion.status,"review_required":promotion.review_required,"reasons":promotion.reasons}}
    finally:
        await conn.close()


async def calibration_loop(dsn: str, *, model_version: str = "tactical-v0.1", interval_seconds: int = 60):
    while True:
        try: await recompute_calibration(dsn, model_version=model_version)
        except asyncio.CancelledError: raise
        except Exception: pass
        await asyncio.sleep(interval_seconds)


async def _main():
    result=await recompute_calibration(os.environ["VETO_DB_URL"])
    print({"groups":len(result["groups"]),"regimes":len(result["regimes"]),"attribution":len(result["attribution"]),"promotion":result["promotion"]})


if __name__ == "__main__": asyncio.run(_main())
