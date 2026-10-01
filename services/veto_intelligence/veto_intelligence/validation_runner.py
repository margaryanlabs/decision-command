from __future__ import annotations

import asyncio
import hashlib
from typing import Any

from .calibration_facts import FEATURE_COLUMNS
from .connection import ConnectionSource, open_connection

INTERACTIONS = (
    ("oi_shock_z", "funding_z"),
    ("order_flow_imbalance", "microprice_edge_bps"),
    ("liquidity_vacuum_z", "quote_churn_z"),
    ("liquidation_pressure_z", "liquidity_vacuum_z"),
    ("cvd_price_divergence", "order_flow_imbalance"),
)
COMPACT_FEATURES = frozenset(FEATURE_COLUMNS)
COMPACT_INTERACTIONS = tuple(
    (feature_a, feature_b)
    for feature_a, feature_b in INTERACTIONS
    if feature_a in COMPACT_FEATURES and feature_b in COMPACT_FEATURES
)
VALIDATION_COMPACT_MIN_FACTS = 2_000
VALIDATION_PRIMARY_SCAN_ROW_LIMIT = 1_000_000
VALIDATION_FACT_QUERY_TIMEOUT_SECONDS = 180.0
VALIDATION_MIN_INTERVAL_SECONDS = 3600
VALIDATION_STARTUP_BASE_SECONDS = 90
VALIDATION_STARTUP_SPREAD_SECONDS = 120


def _startup_delay(model_version: str) -> int:
    digest = hashlib.sha256(model_version.encode()).digest()
    offset = int.from_bytes(digest[:2], "big") % VALIDATION_STARTUP_SPREAD_SECONDS
    return VALIDATION_STARTUP_BASE_SECONDS + offset


def _baseline_preserved(model_version: str, fact_count: int, status: str) -> dict[str, Any]:
    return {
        "model_version": model_version,
        "status": status,
        "fact_count": fact_count,
        "validation": [],
        "interactions": [],
        "baseline_preserved": True,
    }


async def recompute_validation(
    source: ConnectionSource,
    *,
    model_version: str = "tactical-v0.1",
) -> dict[str, Any]:
    """Recompute full-history validation while keeping raw facts inside Postgres.

    This preserves the existing walk-forward windows, 80/80 edge-decay test and
    interaction quartile thresholds.  Only compact aggregate rows cross the
    Supavisor/Railway boundary, eliminating the repeated export of hundreds of
    thousands of calibration facts on every validation cycle.
    """
    conn = await open_connection(source)
    try:
        available = await conn.fetchval("select to_regclass('veto.calibration_outcome_facts')")
        if not available:
            return _baseline_preserved(model_version, 0, "FACT_TABLE_UNAVAILABLE")

        estimated_table_rows = int(
            await conn.fetchval(
                """select greatest(c.reltuples,0)::bigint
                     from pg_catalog.pg_class c
                     join pg_catalog.pg_namespace n on n.oid=c.relnamespace
                    where n.nspname='veto'
                      and c.relname='calibration_outcome_facts'"""
            )
            or 0
        )
        if estimated_table_rows > VALIDATION_PRIMARY_SCAN_ROW_LIMIT:
            return {
                **_baseline_preserved(
                    model_version,
                    0,
                    "PRIMARY_SCAN_DEFERRED_OVERSIZE",
                ),
                "estimated_table_rows": estimated_table_rows,
                "runtime_scan_limit": VALIDATION_PRIMARY_SCAN_ROW_LIMIT,
            }

        fact_count = int(
            await conn.fetchval(
                "select count(*) from veto.calibration_outcome_facts where model_version=$1",
                model_version,
                timeout=VALIDATION_FACT_QUERY_TIMEOUT_SECONDS,
            )
            or 0
        )
        if fact_count < VALIDATION_COMPACT_MIN_FACTS:
            return _baseline_preserved(
                model_version,
                fact_count,
                "INSUFFICIENT_COMPACT_FACTS",
            )

        # rolling_walk_forward uses train=120, test=40, stride=40.  Because every
        # test fold has the same size, the mean of fold means is exactly the mean
        # across the contiguous test rows 121..(120 + folds*40).  Keep the edge
        # decay path separate because it includes edge rows even when hit labels
        # are missing, matching the previous Python implementation.
        summary_rows = await conn.fetch(
            """with base as (
                   select action,direction,horizon,
                          directional_edge_bps::double precision as edge,
                          direction_correct,source_signal_created_at,
                          ctid as source_ctid
                     from veto.calibration_outcome_facts
                    where model_version=$1
                      and direction in ('long','short')
               ),
               groups as (
                   select action,direction,horizon
                     from base
                    group by action,direction,horizon
               ),
               paired_ranked as (
                   select *,
                          row_number() over(
                              partition by action,direction,horizon
                              order by source_signal_created_at,source_ctid
                          ) as paired_rn,
                          count(*) over(
                              partition by action,direction,horizon
                          ) as paired_n
                     from base
                    where edge is not null
                      and direction_correct is not null
               ),
               paired_window as (
                   select *,
                          greatest(0,floor((paired_n-120)/40.0)::int) as folds
                     from paired_ranked
               ),
               paired_agg as (
                   select action,direction,horizon,
                          max(paired_n)::bigint as paired_n,
                          max(folds)::int as folds,
                          avg(edge) filter(
                              where folds>0
                                and paired_rn>120
                                and paired_rn<=120+folds*40
                          )::float8 as walk_forward_mean_edge_bps,
                          avg((direction_correct::int)::double precision) filter(
                              where folds>0
                                and paired_rn>120
                                and paired_rn<=120+folds*40
                          )::float8 as walk_forward_hit_rate
                     from paired_window
                    group by action,direction,horizon
               ),
               edge_ranked as (
                   select *,
                          row_number() over(
                              partition by action,direction,horizon
                              order by source_signal_created_at,source_ctid
                          ) as edge_rn,
                          count(*) over(
                              partition by action,direction,horizon
                          ) as edge_n
                     from base
                    where edge is not null
               ),
               edge_agg as (
                   select action,direction,horizon,
                          max(edge_n)::bigint as edge_n,
                          avg(edge) filter(
                              where edge_n>=160
                                and edge_rn>edge_n-160
                                and edge_rn<=edge_n-80
                          )::float8 as prior_edge_bps,
                          avg(edge) filter(
                              where edge_n>=160
                                and edge_rn>edge_n-80
                          )::float8 as recent_edge_bps
                     from edge_ranked
                    group by action,direction,horizon
               )
               select g.action,g.direction,g.horizon,
                      coalesce(p.folds,0)::int as walk_forward_folds,
                      p.walk_forward_mean_edge_bps,
                      p.walk_forward_hit_rate,
                      coalesce(e.edge_n,0)::bigint as edge_n,
                      e.prior_edge_bps,e.recent_edge_bps
                 from groups g
                 left join paired_agg p using(action,direction,horizon)
                 left join edge_agg e using(action,direction,horizon)
                order by g.action,g.direction,g.horizon""",
            model_version,
            timeout=VALIDATION_FACT_QUERY_TIMEOUT_SECONDS,
        )

        prior_rows = await conn.fetch(
            """select action,direction,horizon,median_mfe_bps,median_mae_bps
                 from veto.validation_summaries
                where model_version=$1""",
            model_version,
        )
        prior_path = {
            (row["action"], row["direction"], row["horizon"]): (
                row["median_mfe_bps"],
                row["median_mae_bps"],
            )
            for row in prior_rows
        }

        summaries: list[dict[str, Any]] = []
        for row in summary_rows:
            action = str(row["action"])
            direction = str(row["direction"])
            horizon = str(row["horizon"])
            folds = int(row["walk_forward_folds"] or 0)
            wf_edge = (
                None
                if row["walk_forward_mean_edge_bps"] is None
                else float(row["walk_forward_mean_edge_bps"])
            )
            wf_hit = (
                None
                if row["walk_forward_hit_rate"] is None
                else float(row["walk_forward_hit_rate"])
            )
            edge_n = int(row["edge_n"] or 0)
            if edge_n < 160:
                decay_status = "INSUFFICIENT"
                recent_edge = None
                prior_edge = None
                retention = None
            else:
                prior_edge = float(row["prior_edge_bps"])
                recent_edge = float(row["recent_edge_bps"])
                if abs(prior_edge) < 1e-9:
                    decay_status = "STABLE"
                    retention = None
                else:
                    retention = recent_edge / prior_edge
                    decay_status = (
                        "DECAY"
                        if prior_edge >= 2.0
                        and (recent_edge <= 0 or retention < 0.45)
                        else "STABLE"
                    )

            median_mfe, median_mae = prior_path.get(
                (action, direction, horizon),
                (None, None),
            )
            await conn.execute(
                """insert into veto.validation_summaries(
                     model_version,action,direction,horizon,computed_at,walk_forward_folds,
                     walk_forward_mean_edge_bps,walk_forward_hit_rate,decay_status,
                     recent_edge_bps,prior_edge_bps,retention_ratio,median_mfe_bps,
                     median_mae_bps
                   ) values($1,$2,$3,$4,now(),$5,$6,$7,$8,$9,$10,$11,$12,$13)
                   on conflict(model_version,action,direction,horizon) do update set
                     computed_at=excluded.computed_at,
                     walk_forward_folds=excluded.walk_forward_folds,
                     walk_forward_mean_edge_bps=excluded.walk_forward_mean_edge_bps,
                     walk_forward_hit_rate=excluded.walk_forward_hit_rate,
                     decay_status=excluded.decay_status,
                     recent_edge_bps=excluded.recent_edge_bps,
                     prior_edge_bps=excluded.prior_edge_bps,
                     retention_ratio=excluded.retention_ratio,
                     median_mfe_bps=coalesce(veto.validation_summaries.median_mfe_bps,excluded.median_mfe_bps),
                     median_mae_bps=coalesce(veto.validation_summaries.median_mae_bps,excluded.median_mae_bps)""",
                model_version,
                action,
                direction,
                horizon,
                folds,
                wf_edge,
                wf_hit,
                decay_status,
                recent_edge,
                prior_edge,
                retention,
                median_mfe,
                median_mae,
            )
            summaries.append(
                {
                    "action": action,
                    "direction": direction,
                    "horizon": horizon,
                    "folds": folds,
                    "walk_forward_edge_bps": wf_edge,
                    "walk_forward_hit_rate": wf_hit,
                    "decay_status": decay_status,
                    "median_mfe_bps": None if median_mfe is None else float(median_mfe),
                    "median_mae_bps": None if median_mae is None else float(median_mae),
                    "path_metrics_source": "PRESERVED_BASELINE",
                }
            )

        # interaction_spread chooses thresholds at zero-based
        # floor((n-1)*q), q=.25/.75, then includes all rows beyond those
        # thresholds (including ties).  The ranked CTE reproduces that contract
        # without shipping the underlying feature triples to Railway.
        interaction_rows_raw = await conn.fetch(
            """with interaction_rows as (
                   select facts.action,facts.direction,facts.horizon,p.feature_a,p.feature_b,
                          p.value_a::double precision as value_a,
                          p.value_b::double precision as value_b,
                          facts.directional_edge_bps::double precision as edge,
                          facts.source_signal_created_at,
                          facts.ctid as source_ctid
                     from veto.calibration_outcome_facts facts
                     cross join lateral (values
                       ('oi_shock_z','funding_z',oi_shock_z,funding_z),
                       ('order_flow_imbalance','microprice_edge_bps',
                           order_flow_imbalance,microprice_edge_bps),
                       ('liquidity_vacuum_z','quote_churn_z',
                           liquidity_vacuum_z,quote_churn_z),
                       ('cvd_price_divergence','order_flow_imbalance',
                           cvd_price_divergence,order_flow_imbalance)
                     ) p(feature_a,feature_b,value_a,value_b)
                    where facts.model_version=$1
                      and facts.direction in ('long','short')
                      and facts.directional_edge_bps is not null
               ),
               ranked as (
                   select *,
                          row_number() over(
                              partition by direction,horizon,feature_a,feature_b
                              order by value_a,action,source_signal_created_at,source_ctid
                          ) as rn_a,
                          row_number() over(
                              partition by direction,horizon,feature_a,feature_b
                              order by value_b,action,source_signal_created_at,source_ctid
                          ) as rn_b,
                          count(*) over(
                              partition by direction,horizon,feature_a,feature_b
                          ) as n
                     from interaction_rows
                    where value_a is not null and value_b is not null
               ),
               thresholds as (
                   select direction,horizon,feature_a,feature_b,max(n)::bigint as n,
                          max(value_a) filter(
                              where rn_a=floor((n-1)*0.25)::bigint+1
                          )::float8 as a_low,
                          max(value_a) filter(
                              where rn_a=floor((n-1)*0.75)::bigint+1
                          )::float8 as a_high,
                          max(value_b) filter(
                              where rn_b=floor((n-1)*0.25)::bigint+1
                          )::float8 as b_low,
                          max(value_b) filter(
                              where rn_b=floor((n-1)*0.75)::bigint+1
                          )::float8 as b_high
                     from ranked
                    group by direction,horizon,feature_a,feature_b
               )
               select t.direction,t.horizon,t.feature_a,t.feature_b,t.n,
                      case when t.n<40 then null
                           else avg(r.edge) filter(
                               where r.value_a>=t.a_high and r.value_b>=t.b_high
                           ) end::float8 as high_high_edge_bps,
                      case when t.n<40 then null
                           else avg(r.edge) filter(
                               where r.value_a<=t.a_low and r.value_b<=t.b_low
                           ) end::float8 as low_low_edge_bps
                 from thresholds t
                 join ranked r using(direction,horizon,feature_a,feature_b)
                group by t.direction,t.horizon,t.feature_a,t.feature_b,t.n
                order by t.direction,t.horizon,t.feature_a,t.feature_b""",
            model_version,
            timeout=VALIDATION_FACT_QUERY_TIMEOUT_SECONDS,
        )

        interaction_rows: list[dict[str, Any]] = []
        for row in interaction_rows_raw:
            n = int(row["n"] or 0)
            hh = (
                None
                if row["high_high_edge_bps"] is None
                else float(row["high_high_edge_bps"])
            )
            ll = (
                None
                if row["low_low_edge_bps"] is None
                else float(row["low_low_edge_bps"])
            )
            spread = hh - ll if hh is not None and ll is not None else None
            await conn.execute(
                """insert into veto.feature_interaction_summaries(
                     model_version,horizon,direction,feature_a,feature_b,computed_at,n,
                     high_high_edge_bps,low_low_edge_bps,spread_bps
                   ) values($1,$2,$3,$4,$5,now(),$6,$7,$8,$9)
                   on conflict(model_version,horizon,direction,feature_a,feature_b) do update set
                     computed_at=excluded.computed_at,n=excluded.n,
                     high_high_edge_bps=excluded.high_high_edge_bps,
                     low_low_edge_bps=excluded.low_low_edge_bps,
                     spread_bps=excluded.spread_bps""",
                model_version,
                str(row["horizon"]),
                str(row["direction"]),
                str(row["feature_a"]),
                str(row["feature_b"]),
                n,
                hh,
                ll,
                spread,
            )
            interaction_rows.append(
                {
                    "direction": str(row["direction"]),
                    "horizon": str(row["horizon"]),
                    "feature_a": str(row["feature_a"]),
                    "feature_b": str(row["feature_b"]),
                    "n": n,
                    "high_high_edge_bps": hh,
                    "low_low_edge_bps": ll,
                    "spread_bps": spread,
                }
            )

        return {
            "model_version": model_version,
            "status": "LIVE_COMPACT",
            "fact_count": fact_count,
            "validation": summaries,
            "interactions": interaction_rows,
            "baseline_preserved": False,
            "path_metrics_source": "PRESERVED_BASELINE",
        }
    finally:
        await conn.close()


async def validation_loop(
    source: ConnectionSource,
    *,
    model_version: str = "tactical-v0.1",
    interval_seconds: int = 180,
) -> None:
    await asyncio.sleep(_startup_delay(model_version))
    effective_interval = max(interval_seconds, VALIDATION_MIN_INTERVAL_SECONDS)
    while True:
        try:
            result = await recompute_validation(source, model_version=model_version)
            if result.get("status") != "LIVE_COMPACT":
                print(
                    "validation-runner baseline preserved: "
                    f"{model_version} · {result.get('status')} · facts={result.get('fact_count', 0)}"
                )
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            print(
                "validation-runner error: "
                f"model={model_version} type={type(exc).__name__} detail={exc}"
            )
        await asyncio.sleep(effective_interval)
