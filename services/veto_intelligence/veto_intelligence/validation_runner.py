from __future__ import annotations

import asyncio
from collections import defaultdict
from contextlib import nullcontext
from statistics import mean, median

from .connection import open_connection
from .validation import detect_edge_decay, interaction_spread, path_excursion, rolling_walk_forward

INTERACTIONS=(
    ("oi_shock_z","funding_z"),
    ("order_flow_imbalance","microprice_edge_bps"),
    ("liquidity_vacuum_z","quote_churn_z"),
    ("liquidation_pressure_z","liquidity_vacuum_z"),
    ("cvd_price_divergence","order_flow_imbalance"),
)

async def recompute_validation(dsn:str, *, model_version:str="tactical-v0.1") -> dict:
    conn=await open_connection(dsn)
    try:
        rows=await conn.fetch(
            """
            select s.id::text as id,s.symbol,s.action,s.direction,s.created_at,s.evidence,
                   o.horizon,o.entry_price,o.future_price,o.directional_edge_bps,o.direction_correct,o.observed_at
            from veto.signal_observations s
            join veto.signal_outcomes o on o.signal_id=s.id
            where s.model_version=$1 and s.direction in ('long','short')
            order by s.action,s.direction,o.horizon,s.created_at
            """, model_version,
        )
        grouped=defaultdict(list)
        for r in rows:
            grouped[(r["action"],r["direction"],r["horizon"])].append(r)

        summaries=[]
        interaction_rows=[]
        # These derived research writes are idempotent and recomputed periodically.
        # Keep the expensive path reads in autocommit mode so they do not pin one
        # database transaction (and its locks) for tens of seconds.
        with nullcontext():
            for (action,direction,horizon), items in grouped.items():
                edges=[float(r["directional_edge_bps"]) for r in items if r["directional_edge_bps"] is not None]
                hits=[bool(r["direction_correct"]) for r in items if r["direction_correct"] is not None]
                folds=rolling_walk_forward(edges,hits,train_size=120,test_size=40) if len(edges)>=160 else []
                wf_edge=mean([f.test_mean_edge_bps for f in folds if f.test_mean_edge_bps is not None]) if folds else None
                wf_hit=mean([f.test_hit_rate for f in folds if f.test_hit_rate is not None]) if folds else None
                decay=detect_edge_decay(edges,window=80) if edges else detect_edge_decay([],window=80)
                mfes=[]; maes=[]
                for r in items[-250:]:
                    path=await conn.fetch(
                        """select mid_price from veto.feature_snapshots
                           where symbol=$1 and event_ts between $2 and $3 and mid_price is not null
                           order by event_ts""",
                        r["symbol"],r["created_at"],r["observed_at"],
                    )
                    prices=[float(x["mid_price"]) for x in path if x["mid_price"]]
                    if prices and float(r["entry_price"] or 0)>0:
                        try:
                            ex=path_excursion(float(r["entry_price"]),prices,direction)
                            mfes.append(ex.mfe_bps); maes.append(ex.mae_bps)
                        except ValueError:
                            pass
                median_mfe=median(mfes) if mfes else None; median_mae=median(maes) if maes else None
                await conn.execute(
                    """insert into veto.validation_summaries(model_version,action,direction,horizon,computed_at,walk_forward_folds,walk_forward_mean_edge_bps,walk_forward_hit_rate,decay_status,recent_edge_bps,prior_edge_bps,retention_ratio,median_mfe_bps,median_mae_bps)
                    values($1,$2,$3,$4,now(),$5,$6,$7,$8,$9,$10,$11,$12,$13)
                    on conflict(model_version,action,direction,horizon) do update set computed_at=excluded.computed_at,walk_forward_folds=excluded.walk_forward_folds,walk_forward_mean_edge_bps=excluded.walk_forward_mean_edge_bps,walk_forward_hit_rate=excluded.walk_forward_hit_rate,decay_status=excluded.decay_status,recent_edge_bps=excluded.recent_edge_bps,prior_edge_bps=excluded.prior_edge_bps,retention_ratio=excluded.retention_ratio,median_mfe_bps=excluded.median_mfe_bps,median_mae_bps=excluded.median_mae_bps""",
                    model_version,action,direction,horizon,len(folds),wf_edge,wf_hit,decay.status,decay.recent_mean_edge_bps,decay.prior_mean_edge_bps,decay.retention_ratio,median_mfe,median_mae,
                )
                summaries.append({"action":action,"direction":direction,"horizon":horizon,"folds":len(folds),"walk_forward_edge_bps":wf_edge,"walk_forward_hit_rate":wf_hit,"decay_status":decay.status,"median_mfe_bps":median_mfe,"median_mae_bps":median_mae})

            base_rows=await conn.fetch(
                """
                select s.direction,o.horizon,s.evidence,o.directional_edge_bps
                from veto.signal_observations s join veto.signal_outcomes o on o.signal_id=s.id
                where s.model_version=$1 and s.direction in ('long','short') and o.directional_edge_bps is not null
                """,model_version,
            )
            buckets=defaultdict(list)
            import json
            for r in base_rows:
                ev=r["evidence"] or {}
                if isinstance(ev,str):
                    try: ev=json.loads(ev)
                    except Exception: ev={}
                features=ev.get("features") or {}
                for a,b in INTERACTIONS:
                    va,vb=features.get(a),features.get(b)
                    if isinstance(va,(int,float)) and isinstance(vb,(int,float)):
                        buckets[(r["direction"],r["horizon"],a,b)].append((float(va),float(vb),float(r["directional_edge_bps"])))
            for (direction,horizon,a,b), vals in buckets.items():
                result=interaction_spread(vals)
                await conn.execute(
                    """insert into veto.feature_interaction_summaries(model_version,horizon,direction,feature_a,feature_b,computed_at,n,high_high_edge_bps,low_low_edge_bps,spread_bps)
                    values($1,$2,$3,$4,$5,now(),$6,$7,$8,$9)
                    on conflict(model_version,horizon,direction,feature_a,feature_b) do update set computed_at=excluded.computed_at,n=excluded.n,high_high_edge_bps=excluded.high_high_edge_bps,low_low_edge_bps=excluded.low_low_edge_bps,spread_bps=excluded.spread_bps""",
                    model_version,horizon,direction,a,b,result["n"],result["high_high_edge_bps"],result["low_low_edge_bps"],result["spread_bps"],
                )
                interaction_rows.append({"direction":direction,"horizon":horizon,"feature_a":a,"feature_b":b,**result})
        return {"model_version":model_version,"validation":summaries,"interactions":interaction_rows}
    finally:
        await conn.close()

async def validation_loop(dsn:str, *, model_version:str="tactical-v0.1", interval_seconds:int=180):
    while True:
        try: await recompute_validation(dsn,model_version=model_version)
        except asyncio.CancelledError: raise
        except Exception as exc: print(f"validation-runner error: {exc}")
        await asyncio.sleep(interval_seconds)
