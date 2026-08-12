from __future__ import annotations

import asyncio
import json
import os

import asyncpg

from .champion import ModelEvidence, compare_models, rollback_guard
from .connection import open_connection
from .model_specs import CHALLENGER, CHAMPION


async def _evidence(conn: asyncpg.Connection, version: str) -> ModelEvidence:
    row = await conn.fetchrow(
        """
        with cal as (
          select coalesce(sum(n),0)::int n
          from veto.calibration_summaries
          where model_version=$1 and direction in ('long','short')
        ), val as (
          select avg(walk_forward_mean_edge_bps) filter(where walk_forward_folds>0) oos_edge,
                 avg(walk_forward_hit_rate) filter(where walk_forward_folds>0) hit_rate,
                 avg(retention_ratio) filter(where retention_ratio is not null) decay_ratio
          from veto.validation_summaries
          where model_version=$1 and direction in ('long','short')
        ), reg as (
          select count(distinct regime)::int stable_regimes
          from veto.regime_calibration_summaries
          where model_version=$1 and direction in ('long','short') and status in ('PROMISING','ELIGIBLE')
        )
        select cal.n,val.oos_edge,val.hit_rate,val.decay_ratio,reg.stable_regimes from cal,val,reg
        """,
        version,
    )
    return ModelEvidence(
        version=version,
        n=int(row["n"] or 0),
        mean_oos_edge_bps=float(row["oos_edge"]) if row["oos_edge"] is not None else None,
        hit_rate=float(row["hit_rate"]) if row["hit_rate"] is not None else None,
        decay_ratio=float(row["decay_ratio"]) if row["decay_ratio"] is not None else None,
        stable_regimes=int(row["stable_regimes"] or 0),
    )


async def recompute_champion_challenger(dsn: str) -> dict:
    conn = await open_connection(dsn)
    try:
        champion = await _evidence(conn, CHAMPION.version)
        challenger = await _evidence(conn, CHALLENGER.version)
        comparison = compare_models(champion, challenger)
        health = rollback_guard(champion)
        status = "ROLLBACK_REVIEW" if health.review_required else comparison.status
        reasons = [*health.reasons, *comparison.reasons]
        champion_status = await conn.fetchval("select status from veto.model_versions where version=$1", CHAMPION.version) or "shadow"
        challenger_status = await conn.fetchval("select status from veto.model_versions where version=$1", CHALLENGER.version) or "shadow"
        await conn.execute(
            """
            insert into public.veto_champion_challenger_latest(
              pair_id,computed_at,champion_version,challenger_version,champion_status,challenger_status,
              comparison_status,review_required,champion_n,challenger_n,champion_oos_edge_bps,
              challenger_oos_edge_bps,edge_delta_bps,champion_hit_rate,challenger_hit_rate,
              champion_decay_ratio,challenger_decay_ratio,reasons
            ) values('tactical-primary',now(),$1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16::jsonb)
            on conflict(pair_id) do update set
              computed_at=excluded.computed_at,champion_version=excluded.champion_version,
              challenger_version=excluded.challenger_version,champion_status=excluded.champion_status,
              challenger_status=excluded.challenger_status,comparison_status=excluded.comparison_status,
              review_required=excluded.review_required,champion_n=excluded.champion_n,challenger_n=excluded.challenger_n,
              champion_oos_edge_bps=excluded.champion_oos_edge_bps,challenger_oos_edge_bps=excluded.challenger_oos_edge_bps,
              edge_delta_bps=excluded.edge_delta_bps,champion_hit_rate=excluded.champion_hit_rate,
              challenger_hit_rate=excluded.challenger_hit_rate,champion_decay_ratio=excluded.champion_decay_ratio,
              challenger_decay_ratio=excluded.challenger_decay_ratio,reasons=excluded.reasons
            """,
            champion.version,challenger.version,champion_status,challenger_status,status,
            bool(health.review_required or comparison.review_required),champion.n,challenger.n,
            champion.mean_oos_edge_bps,challenger.mean_oos_edge_bps,comparison.edge_delta_bps,
            champion.hit_rate,challenger.hit_rate,champion.decay_ratio,challenger.decay_ratio,json.dumps(reasons),
        )
        return {"status":status,"review_required":bool(health.review_required or comparison.review_required),"reasons":reasons}
    finally:
        await conn.close()


async def champion_loop(dsn: str, interval_seconds: int = 180):
    while True:
        try:
            await recompute_champion_challenger(dsn)
        except asyncio.CancelledError:
            raise
        except Exception:
            pass
        await asyncio.sleep(interval_seconds)


if __name__ == "__main__":
    print(asyncio.run(recompute_champion_challenger(os.environ["VETO_DB_URL"])))
