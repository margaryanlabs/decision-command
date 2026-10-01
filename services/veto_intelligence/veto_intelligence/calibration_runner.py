from __future__ import annotations

import asyncio
import hashlib
import json
import os
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from .calibration import CalibrationRow, as_payload, classify_calibration, wilson_interval
from .calibration_facts import FEATURE_COLUMNS
from .connection import ConnectionSource, ManagedConnection, open_connection
from .promotion import evaluate_promotion

CALIBRATION_COMPACT_MIN_FACTS = 2_000
CALIBRATION_PRIMARY_SCAN_ROW_LIMIT = 1_000_000
CALIBRATION_FACT_QUERY_TIMEOUT_SECONDS = 180.0
CALIBRATION_MIN_INTERVAL_SECONDS = 900
CALIBRATION_STARTUP_BASE_SECONDS = 20
CALIBRATION_STARTUP_SPREAD_SECONDS = 60
# Full-history percentile and attribution scans are intentionally retained for
# statistical reproducibility, but must not run on every worker tick.  A batch
# is refreshed after enough newly materialized facts, or at a bounded age.
CALIBRATION_MIN_NEW_FACTS = 50_000
CALIBRATION_MAX_REFRESH_AGE = timedelta(hours=6)


@dataclass(frozen=True, slots=True)
class CalibrationRefreshGate:
    refresh: bool
    status: str
    new_fact_count: int
    last_computed_at: datetime | None


async def _refresh_gate(
    conn: ManagedConnection,
    *,
    model_version: str,
) -> CalibrationRefreshGate:
    """Return whether a full calibration scan is justified.

    `calibration_summaries` is the serving projection.  This guard preserves
    it while a small delta accumulates and avoids sending a full-history scan
    through Postgres every few minutes.  The limited delta query is supported
    by the materialized-at index added with this contract.
    """
    summaries_available = await conn.fetchval(
        "select to_regclass('veto.calibration_summaries')"
    )
    if not summaries_available:
        return CalibrationRefreshGate(True, "SUMMARY_TABLE_UNAVAILABLE", 0, None)

    last_computed_at = await conn.fetchval(
        "select max(computed_at) from veto.calibration_summaries where model_version=$1",
        model_version,
    )
    if last_computed_at is None:
        return CalibrationRefreshGate(True, "INITIAL_REFRESH", 0, None)

    new_fact_count = int(
        await conn.fetchval(
            """select count(*) from (
                   select 1
                     from veto.calibration_outcome_facts
                    where model_version=$1 and materialized_at>$2
                    order by materialized_at
                    limit $3
                 ) pending""",
            model_version,
            last_computed_at,
            CALIBRATION_MIN_NEW_FACTS,
            timeout=CALIBRATION_FACT_QUERY_TIMEOUT_SECONDS,
        )
        or 0
    )
    age = datetime.now(timezone.utc) - last_computed_at.astimezone(timezone.utc)
    if new_fact_count >= CALIBRATION_MIN_NEW_FACTS:
        return CalibrationRefreshGate(
            True, "INCREMENTAL_BATCH_READY", new_fact_count, last_computed_at
        )
    if new_fact_count and age >= CALIBRATION_MAX_REFRESH_AGE:
        return CalibrationRefreshGate(
            True, "FRESHNESS_DEADLINE", new_fact_count, last_computed_at
        )
    return CalibrationRefreshGate(
        False,
        "NO_NEW_FACTS" if not new_fact_count else "INCREMENTAL_BATCH_PENDING",
        new_fact_count,
        last_computed_at,
    )


def _startup_delay(model_version: str) -> int:
    digest = hashlib.sha256(model_version.encode()).digest()
    offset = int.from_bytes(digest[:2], "big") % CALIBRATION_STARTUP_SPREAD_SECONDS
    return CALIBRATION_STARTUP_BASE_SECONDS + offset


def _baseline_preserved(model_version: str, fact_count: int, status: str) -> dict:
    return {
        "model_version": model_version,
        "status": status,
        "fact_count": fact_count,
        "groups": [],
        "regimes": [],
        "attribution": [],
        "promotion": {
            "status": "BASELINE_PRESERVED",
            "review_required": True,
            "reasons": [
                "Compact calibration facts have not reached the minimum sample gate; "
                "existing persisted calibration summaries remain unchanged."
            ],
        },
    }


async def recompute_calibration(
    source: ConnectionSource,
    *,
    model_version: str = "tactical-v0.1",
) -> dict:
    """Recompute tactical calibration without exporting the full fact history.

    The statistical contract is intentionally unchanged: the same full-history
    groups, continuous median/p10 quantiles, Wilson interval, regime summaries
    and feature-attribution quartiles are retained.  They are recomputed only
    when the bounded refresh gate admits a new batch, while PostgreSQL keeps
    aggregation local and only compact summaries cross the Supavisor/Railway
    boundary.
    """
    conn = await open_connection(source)
    try:
        available = await conn.fetchval(
            "select to_regclass('veto.calibration_outcome_facts')"
        )
        if not available:
            return _baseline_preserved(model_version, 0, "FACT_TABLE_UNAVAILABLE")

        gate = await _refresh_gate(conn, model_version=model_version)
        if not gate.refresh:
            return {
                **_baseline_preserved(model_version, 0, gate.status),
                "new_fact_count": gate.new_fact_count,
                "last_computed_at": (
                    gate.last_computed_at.isoformat()
                    if gate.last_computed_at is not None
                    else None
                ),
            }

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
        if estimated_table_rows > CALIBRATION_PRIMARY_SCAN_ROW_LIMIT:
            return {
                **_baseline_preserved(
                    model_version,
                    0,
                    "PRIMARY_SCAN_DEFERRED_OVERSIZE",
                ),
                "estimated_table_rows": estimated_table_rows,
                "runtime_scan_limit": CALIBRATION_PRIMARY_SCAN_ROW_LIMIT,
                "new_fact_count": gate.new_fact_count,
                "last_computed_at": (
                    gate.last_computed_at.isoformat()
                    if gate.last_computed_at is not None
                    else None
                ),
            }

        fact_count = int(
            await conn.fetchval(
                "select count(*) from veto.calibration_outcome_facts where model_version=$1",
                model_version,
                timeout=CALIBRATION_FACT_QUERY_TIMEOUT_SECONDS,
            )
            or 0
        )
        if fact_count < CALIBRATION_COMPACT_MIN_FACTS:
            return _baseline_preserved(
                model_version,
                fact_count,
                "INSUFFICIENT_COMPACT_FACTS",
            )

        # GROUPING SETS keeps the prior all-regime and per-regime calculations
        # in one server-side scan. percentile_cont matches calibration._quantile
        # for median and p10 (linear interpolation between adjacent observations).
        aggregate_rows = await conn.fetch(
            """select
                     grouping(regime)::int as all_regimes,
                     regime,action,direction,horizon,
                     count(*)::bigint as n,
                     count(*) filter(where direction_correct is true)::bigint as wins,
                     count(direction_correct)::bigint as bool_n,
                     avg(directional_edge_bps)::float8 as mean_edge_bps,
                     percentile_cont(0.50) within group(order by directional_edge_bps)
                       filter(where directional_edge_bps is not null)::float8 as median_edge_bps,
                     percentile_cont(0.10) within group(order by directional_edge_bps)
                       filter(where directional_edge_bps is not null)::float8 as p10_edge_bps,
                     avg(abs_move_bps)::float8 as mean_abs_move_bps
                 from veto.calibration_outcome_facts
                where model_version=$1
                group by grouping sets(
                    (action,direction,horizon),
                    (regime,action,direction,horizon)
                )""",
            model_version,
            timeout=CALIBRATION_FACT_QUERY_TIMEOUT_SECONDS,
        )

        # Preserve summarize_attribution semantics without returning every raw
        # feature row to the worker.  q=max(1,n//4) and the first/last q rows are
        # exactly the quartile slices used by attribution.quartile_edge_spread.
        attribution_rows = await conn.fetch(
            """with feature_rows as (
                   select facts.action,facts.direction,facts.horizon,f.feature_name,
                          f.value::double precision as value,
                          facts.directional_edge_bps::double precision as edge,
                          facts.ctid as source_ctid
                     from veto.calibration_outcome_facts facts
                     cross join lateral (values
                       ('order_flow_imbalance',order_flow_imbalance),
                       ('microprice_edge_bps',microprice_edge_bps),
                       ('depth_imbalance',depth_imbalance),
                       ('cvd_price_divergence',cvd_price_divergence),
                       ('venue_dislocation_bps',venue_dislocation_bps),
                       ('funding_z',funding_z),
                       ('oi_shock_z',oi_shock_z),
                       ('liquidity_vacuum_z',liquidity_vacuum_z),
                       ('quote_churn_z',quote_churn_z),
                       ('volatility_shock_z',volatility_shock_z)
                     ) f(feature_name,value)
                    where facts.model_version=$1
                      and facts.direction in ('long','short')
                      and facts.directional_edge_bps is not null
               ),
               ranked as (
                   select *,
                          row_number() over(
                              partition by feature_name,direction,horizon
                              order by value,action,source_ctid
                          ) as rn,
                          count(*) over(
                              partition by feature_name,direction,horizon
                          ) as n
                     from feature_rows
                    where value is not null
               ),
               bucketed as (
                   select *, greatest(1,floor(n/4.0)::int) as q
                     from ranked
               )
               select feature_name,direction,horizon,max(n)::bigint as n,
                      corr(value,edge)::float8 as pearson_r,
                      (
                        avg(edge) filter(where rn > n-q)
                        - avg(edge) filter(where rn <= q)
                      )::float8 as top_bottom_edge_spread_bps
                 from bucketed
                group by feature_name,direction,horizon
                order by feature_name,direction,horizon""",
            model_version,
            timeout=CALIBRATION_FACT_QUERY_TIMEOUT_SECONDS,
        )

        payload: list[dict] = []
        regime_payload: list[dict] = []
        attribution_payload: list[dict] = []

        for row in aggregate_rows:
            direction = str(row["direction"] or "neutral")
            n = int(row["n"] or 0)
            wins = int(row["wins"] or 0)
            bool_n = int(row["bool_n"] or 0)
            low, high = wilson_interval(wins, bool_n) if bool_n else (None, None)
            mean_edge = (
                None if row["mean_edge_bps"] is None else float(row["mean_edge_bps"])
            )
            median_edge = (
                None if row["median_edge_bps"] is None else float(row["median_edge_bps"])
            )
            p10_edge = (
                None if row["p10_edge_bps"] is None else float(row["p10_edge_bps"])
            )
            mean_abs = (
                None if row["mean_abs_move_bps"] is None else float(row["mean_abs_move_bps"])
            )
            status, eligible = classify_calibration(
                n=n,
                direction=direction,
                mean_edge_bps=mean_edge,
                wilson_low=low,
                p10_edge_bps=p10_edge,
            )
            summary = CalibrationRow(
                action=str(row["action"]),
                direction=direction,
                horizon=str(row["horizon"]),
                n=n,
                wins=wins,
                hit_rate=(wins / bool_n) if bool_n else None,
                wilson_low=low,
                wilson_high=high,
                mean_edge_bps=mean_edge,
                median_edge_bps=median_edge,
                p10_edge_bps=p10_edge,
                mean_abs_move_bps=mean_abs,
                status=status,
                eligible_for_review=eligible,
            )
            item = as_payload(summary)
            if int(row["all_regimes"] or 0) == 1:
                payload.append(item)
                await conn.execute(
                    """insert into veto.calibration_summaries(
                         model_version,action,direction,horizon,computed_at,n,wins,hit_rate,
                         wilson_low,wilson_high,mean_edge_bps,median_edge_bps,p10_edge_bps,
                         mean_abs_move_bps,status,eligible_for_review
                       ) values($1,$2,$3,$4,now(),$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
                       on conflict(model_version,action,direction,horizon) do update set
                         computed_at=excluded.computed_at,n=excluded.n,wins=excluded.wins,
                         hit_rate=excluded.hit_rate,wilson_low=excluded.wilson_low,
                         wilson_high=excluded.wilson_high,mean_edge_bps=excluded.mean_edge_bps,
                         median_edge_bps=excluded.median_edge_bps,p10_edge_bps=excluded.p10_edge_bps,
                         mean_abs_move_bps=excluded.mean_abs_move_bps,status=excluded.status,
                         eligible_for_review=excluded.eligible_for_review""",
                    model_version,
                    summary.action,
                    summary.direction,
                    summary.horizon,
                    summary.n,
                    summary.wins,
                    summary.hit_rate,
                    summary.wilson_low,
                    summary.wilson_high,
                    summary.mean_edge_bps,
                    summary.median_edge_bps,
                    summary.p10_edge_bps,
                    summary.mean_abs_move_bps,
                    summary.status,
                    summary.eligible_for_review,
                )
            else:
                regime = str(row["regime"] or "UNKNOWN")
                regime_payload.append({"regime": regime, **item})
                await conn.execute(
                    """insert into veto.regime_calibration_summaries(
                         model_version,regime,action,direction,horizon,computed_at,n,hit_rate,
                         wilson_low,mean_edge_bps,p10_edge_bps,status
                       ) values($1,$2,$3,$4,$5,now(),$6,$7,$8,$9,$10,$11)
                       on conflict(model_version,regime,action,direction,horizon) do update set
                         computed_at=excluded.computed_at,n=excluded.n,hit_rate=excluded.hit_rate,
                         wilson_low=excluded.wilson_low,mean_edge_bps=excluded.mean_edge_bps,
                         p10_edge_bps=excluded.p10_edge_bps,status=excluded.status""",
                    model_version,
                    regime,
                    summary.action,
                    summary.direction,
                    summary.horizon,
                    summary.n,
                    summary.hit_rate,
                    summary.wilson_low,
                    summary.mean_edge_bps,
                    summary.p10_edge_bps,
                    summary.status,
                )

        for row in attribution_rows:
            n = int(row["n"] or 0)
            pearson_r = (
                None if row["pearson_r"] is None else float(row["pearson_r"])
            )
            spread = (
                None
                if row["top_bottom_edge_spread_bps"] is None
                else float(row["top_bottom_edge_spread_bps"])
            )
            if n < 30:
                status = "INSUFFICIENT"
            elif pearson_r is None or spread is None:
                status = "UNSTABLE"
            elif abs(pearson_r) >= 0.20 and abs(spread) >= 3:
                status = "ASSOCIATED"
            else:
                status = "WEAK"
            item = {
                "feature_name": str(row["feature_name"]),
                "direction": str(row["direction"]),
                "horizon": str(row["horizon"]),
                "n": n,
                "pearson_r": pearson_r,
                "top_bottom_edge_spread_bps": spread,
                "status": status,
            }
            attribution_payload.append(item)
            await conn.execute(
                """insert into veto.feature_attribution_summaries(
                     model_version,feature_name,direction,horizon,computed_at,n,pearson_r,
                     top_bottom_edge_spread_bps,status
                   ) values($1,$2,$3,$4,now(),$5,$6,$7,$8)
                   on conflict(model_version,feature_name,direction,horizon) do update set
                     computed_at=excluded.computed_at,n=excluded.n,pearson_r=excluded.pearson_r,
                     top_bottom_edge_spread_bps=excluded.top_bottom_edge_spread_bps,
                     status=excluded.status""",
                model_version,
                item["feature_name"],
                item["direction"],
                item["horizon"],
                item["n"],
                item["pearson_r"],
                item["top_bottom_edge_spread_bps"],
                item["status"],
            )

        validation = [
            dict(row)
            for row in await conn.fetch(
                """select action,direction,horizon,walk_forward_folds,
                          walk_forward_mean_edge_bps,walk_forward_hit_rate,decay_status
                     from veto.validation_summaries where model_version=$1""",
                model_version,
            )
        ]
        promotion = evaluate_promotion(payload, validation)
        model_status = (
            await conn.fetchval(
                "select status from veto.model_versions where version=$1",
                model_version,
            )
            or "shadow"
        )
        eligible = [group for group in payload if group["eligible_for_review"]]
        best = max(
            eligible or payload,
            key=lambda group: (
                group.get("wilson_low") or 0,
                group.get("mean_edge_bps") or -1e9,
                group.get("n") or 0,
            ),
            default=None,
        )
        best_regime = max(
            regime_payload,
            key=lambda group: (
                group.get("wilson_low") or 0,
                group.get("mean_edge_bps") or -1e9,
                group.get("n") or 0,
            ),
            default=None,
        )
        total = sum(int(group.get("n") or 0) for group in payload)
        await conn.execute(
            """insert into public.veto_model_governance_latest(
                 model_version,computed_at,model_status,review_status,total_groups,
                 eligible_groups,total_observations,best_horizon,best_direction,best_action,
                 best_hit_rate,best_wilson_low,best_mean_edge_bps,best_regime,reasons
               ) values($1,now(),$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14::jsonb)
               on conflict(model_version) do update set
                 computed_at=excluded.computed_at,model_status=excluded.model_status,
                 review_status=excluded.review_status,total_groups=excluded.total_groups,
                 eligible_groups=excluded.eligible_groups,total_observations=excluded.total_observations,
                 best_horizon=excluded.best_horizon,best_direction=excluded.best_direction,
                 best_action=excluded.best_action,best_hit_rate=excluded.best_hit_rate,
                 best_wilson_low=excluded.best_wilson_low,best_mean_edge_bps=excluded.best_mean_edge_bps,
                 best_regime=excluded.best_regime,reasons=excluded.reasons""",
            model_version,
            model_status,
            promotion.status,
            len(payload),
            len(eligible),
            total,
            best.get("horizon") if best else None,
            best.get("direction") if best else None,
            best.get("action") if best else None,
            best.get("hit_rate") if best else None,
            best.get("wilson_low") if best else None,
            best.get("mean_edge_bps") if best else None,
            best_regime.get("regime") if best_regime else None,
            json.dumps(promotion.reasons),
        )
        return {
            "model_version": model_version,
            "status": "LIVE",
            "refresh_reason": gate.status,
            "fact_count": fact_count,
            "groups": payload,
            "regimes": regime_payload,
            "attribution": attribution_payload,
            "promotion": {
                "status": promotion.status,
                "review_required": promotion.review_required,
                "reasons": promotion.reasons,
            },
        }
    finally:
        await conn.close()


async def calibration_loop(
    source: ConnectionSource,
    *,
    model_version: str = "tactical-v0.1",
    interval_seconds: int = 60,
):
    await asyncio.sleep(_startup_delay(model_version))
    effective_interval = max(interval_seconds, CALIBRATION_MIN_INTERVAL_SECONDS)
    while True:
        try:
            result = await recompute_calibration(source, model_version=model_version)
            if result.get("status") != "LIVE":
                print(
                    "calibration-runner baseline preserved: "
                    f"{model_version} · {result.get('status')} · facts={result.get('fact_count', 0)}"
                )
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            print(
                "calibration-runner error: "
                f"model={model_version} type={type(exc).__name__} detail={exc}"
            )
        await asyncio.sleep(effective_interval)


async def _main():
    result = await recompute_calibration(os.environ["VETO_DB_URL"])
    print(
        {
            "status": result.get("status"),
            "facts": result.get("fact_count"),
            "groups": len(result["groups"]),
            "regimes": len(result["regimes"]),
            "attribution": len(result["attribution"]),
            "promotion": result["promotion"],
        }
    )


if __name__ == "__main__":
    asyncio.run(_main())
