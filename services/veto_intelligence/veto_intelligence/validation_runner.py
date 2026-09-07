from __future__ import annotations

import asyncio
import hashlib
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
RESEARCH_QUERY_TIMEOUT_SECONDS=90.0
VALIDATION_MIN_INTERVAL_SECONDS=900
VALIDATION_STARTUP_BASE_SECONDS=90
VALIDATION_STARTUP_SPREAD_SECONDS=120


def _startup_delay(model_version:str)->int:
    digest=hashlib.sha256(model_version.encode()).digest()
    offset=int.from_bytes(digest[:2],"big")%VALIDATION_STARTUP_SPREAD_SECONDS
    return VALIDATION_STARTUP_BASE_SECONDS+offset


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
            """, model_version, timeout=RESEARCH_QUERY_TIMEOUT_SECONDS,
        )
        grouped=defaultdict(list)
        for r in rows:
            grouped[(r["action"],r["direction"],r["horizon"])].append(r)

        # MFE/MAE only depend on the path extrema for each direction. Fetch those extrema
        # once for the latest 250 observations per validation group instead of issuing up
        # to thousands of feature-path round trips from Python.
        path_rows=await conn.fetch(
            """
            with sampled as (
                select s.id,s.symbol,s.action,s.direction,s.created_at,
                       o.horizon,o.entry_price,o.observed_at,
                       row_number() over(
                           partition by s.action,s.direction,o.horizon
                           order by s.created_at desc,s.id desc
                       ) as rn
                from veto.signal_observations s
                join veto.signal_outcomes o on o.signal_id=s.id
                where s.model_version=$1 and s.direction in ('long','short')
            )
            select sampled.id::text as id,sampled.horizon,sampled.direction,
                   sampled.entry_price::float8 as entry_price,
                   min(f.mid_price)::float8 as minimum_price,
                   max(f.mid_price)::float8 as maximum_price
            from sampled
            join veto.feature_snapshots f
              on f.symbol=sampled.symbol
             and f.event_ts between sampled.created_at and sampled.observed_at
             and f.mid_price is not null
            where sampled.rn<=250
            group by sampled.id,sampled.horizon,sampled.direction,sampled.entry_price
            """, model_version, timeout=RESEARCH_QUERY_TIMEOUT_SECONDS,
        )
        excursions={}
        for r in path_rows:
            entry=float(r["entry_price"] or 0)
            minimum=float(r["minimum_price"] or 0)
            maximum=float(r["maximum_price"] or 0)
            if min(entry,minimum,maximum)<=0:
                continue
            try:
                excursions[(str(r["id"]),str(r["horizon"]))]=path_excursion(
                    entry,[minimum,maximum],str(r["direction"]),
                )
            except ValueError:
                continue

        summaries=[]
        interaction_rows=[]
        # These derived research writes are idempotent and recomputed periodically.
        # Keep the expensive reads in autocommit mode so they never hold a long DB
        # transaction or lock realtime persistence.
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
                    ex=excursions.get((str(r["id"]),str(r["horizon"])))
                    if ex is not None:
                        mfes.append(ex.mfe_bps); maes.append(ex.mae_bps)
                median_mfe=median(mfes) if mfes else None; median_mae=median(maes) if maes else None
                await conn.execute(
                    """insert into veto.validation_summaries(model_version,action,direction,horizon,computed_at,walk_forward_folds,walk_forward_mean_edge_bps,walk_forward_hit_rate,decay_status,recent_edge_bps,prior_edge_bps,retention_ratio,median_mfe_bps,median_mae_bps)
                    values($1,$2,$3,$4,now(),$5,$6,$7,$8,$9,$10,$11,$12,$13)
                    on conflict(model_version,action,direction,horizon) do update set computed_at=excluded.computed_at,walk_forward_folds=excluded.walk_forward_folds,walk_forward_mean_edge_bps=excluded.walk_forward_mean_edge_bps,walk_forward_hit_rate=excluded.walk_forward_hit_rate,decay_status=excluded.decay_status,recent_edge_bps=excluded.recent_edge_bps,prior_edge_bps=excluded.prior_edge_bps,retention_ratio=excluded.retention_ratio,median_mfe_bps=excluded.median_mfe_bps,median_mae_bps=excluded.median_mae_bps""",
                    model_version,action,direction,horizon,len(folds),wf_edge,wf_hit,decay.status,decay.recent_mean_edge_bps,decay.prior_mean_edge_bps,decay.retention_ratio,median_mfe,median_mae,
                )
                summaries.append({"action":action,"direction":direction,"horizon":horizon,"folds":len(folds),"walk_forward_edge_bps":wf_edge,"walk_forward_hit_rate":wf_hit,"decay_status":decay.status,"median_mfe_bps":median_mfe,"median_mae_bps":median_mae})

            # Reuse the already loaded outcome rows for interaction analysis. The previous
            # implementation repeated the same full signal/outcome join a second time.
            buckets=defaultdict(list)
            import json
            for r in rows:
                if r["directional_edge_bps"] is None:
                    continue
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
    await asyncio.sleep(_startup_delay(model_version))
    effective_interval=max(interval_seconds,VALIDATION_MIN_INTERVAL_SECONDS)
    while True:
        try: await recompute_validation(dsn,model_version=model_version)
        except asyncio.CancelledError: raise
        except Exception as exc: print(f"validation-runner error: {type(exc).__name__}: {exc}")
        await asyncio.sleep(effective_interval)
