from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

from .calibration_facts import upsert_calibration_fact
from .connection import open_connection

HORIZONS: dict[str, int] = {"5s": 5, "30s": 30, "5m": 300, "30m": 1800}
SHADOW_FRONTIER_SIZE = 120
SHADOW_BATCH_SIZE = 50
SHADOW_OUTCOME_PAIR_BATCH_SIZE = 240


@dataclass(slots=True)
class ShadowOutcome:
    signal_id: str
    horizon: str
    observed_at: datetime
    entry_price: float
    future_price: float
    signed_move_bps: float
    abs_move_bps: float
    directional_edge_bps: float | None
    direction_correct: bool | None


def score_forward_outcome(
    entry_price: float,
    future_price: float,
    direction: str | None,
) -> tuple[float, float, float | None, bool | None]:
    if entry_price <= 0 or future_price <= 0:
        raise ValueError("Prices must be positive")
    signed_move_bps = (future_price - entry_price) / entry_price * 10_000.0
    abs_move_bps = abs(signed_move_bps)
    if direction == "long":
        edge = signed_move_bps
        correct = signed_move_bps > 0
    elif direction == "short":
        edge = -signed_move_bps
        correct = signed_move_bps < 0
    else:
        edge = None
        correct = None
    return signed_move_bps, abs_move_bps, edge, correct


async def _due_signal_frontier(
    connection,
    *,
    model_version: str,
    now: datetime,
    frontier_size: int = SHADOW_FRONTIER_SIZE,
    batch_size: int = SHADOW_BATCH_SIZE,
):
    """Return only a bounded recent set of tactical signals with missing due outcomes.

    The previous evaluator rescanned every historical signal for every model every five
    seconds. Production has >1.3M signal rows, so that path stopped advancing outcomes.
    This query first bounds the model timeline to the newest frontier, then checks the
    indexed ``signal_outcomes(signal_id,horizon)`` key and loads full evidence only for
    the small due batch.
    """
    if frontier_size < batch_size or batch_size < 1:
        raise ValueError("shadow frontier must be at least as large as its batch")
    return await connection.fetch(
        """with recent as materialized (
             select id,symbol,created_at,action,direction
               from veto.signal_observations
              where model_version=$1
                and signal_type='tactical_shadow'
              order by created_at desc,id desc
              limit $3
           ), due as (
             select r.*
               from recent r
              where
                (r.created_at + interval '5 seconds' <= $2
                 and not exists (
                   select 1 from veto.signal_outcomes o
                    where o.signal_id=r.id and o.horizon='5s'
                 ))
                or (r.created_at + interval '30 seconds' <= $2
                 and not exists (
                   select 1 from veto.signal_outcomes o
                    where o.signal_id=r.id and o.horizon='30s'
                 ))
                or (r.created_at + interval '5 minutes' <= $2
                 and not exists (
                   select 1 from veto.signal_outcomes o
                    where o.signal_id=r.id and o.horizon='5m'
                 ))
                or (r.created_at + interval '30 minutes' <= $2
                 and not exists (
                   select 1 from veto.signal_outcomes o
                    where o.signal_id=r.id and o.horizon='30m'
                 ))
              order by r.created_at desc,r.id desc
              limit $4
           )
           select d.id::text as id,d.symbol,d.created_at,d.action,d.direction,
                  s.evidence,f.mid_price as entry_price
             from due d
             join veto.signal_observations s on s.id=d.id
             join lateral (
               select mid_price
                 from veto.feature_snapshots f
                where f.symbol=d.symbol
                  and f.event_ts <= d.created_at
                  and f.mid_price is not null
                order by f.event_ts desc
                limit 1
             ) f on true
            order by d.created_at desc,d.id desc""",
        model_version,
        now,
        frontier_size,
        batch_size,
    )


async def _materialize_due_outcomes(
    connection,
    *,
    model_version: str,
    now: datetime,
    frontier_size: int = SHADOW_FRONTIER_SIZE,
    pair_batch_size: int = SHADOW_OUTCOME_PAIR_BATCH_SIZE,
) -> tuple[int, int]:
    """Materialize due outcomes and compact calibration facts in one bounded SQL batch.

    The legacy evaluator issued multiple round-trips per signal/horizon while holding
    a scarce background-pool connection. With four shadow models that created a
    permanent backlog. This path keeps the recent frontier bounded and lets Postgres
    resolve entry/future prices, outcomes and narrow calibration facts set-wise.
    """
    if frontier_size < 1 or pair_batch_size < 1:
        raise ValueError("shadow materialization bounds must be positive")
    row = await connection.fetchrow(
        """with recent as materialized (
             select r.id,r.symbol,r.created_at,r.action,r.direction,s.evidence,
                    entry.mid_price::double precision as entry_price
               from (
                 select id,symbol,created_at,action,direction
                   from veto.signal_observations
                  where model_version=$1
                    and signal_type='tactical_shadow'
                  order by created_at desc,id desc
                  limit $3
               ) r
               join veto.signal_observations s on s.id=r.id
               join lateral (
                 select mid_price
                   from veto.feature_snapshots f
                  where f.symbol=r.symbol
                    and f.event_ts <= r.created_at
                    and f.mid_price is not null
                  order by f.event_ts desc
                  limit 1
               ) entry on true
           ), due as materialized (
             select r.*,h.horizon,h.seconds,
                    r.created_at + (h.seconds * interval '1 second') as due_at
               from recent r
               cross join (values
                 ('5s'::text,5::int),
                 ('30s'::text,30::int),
                 ('5m'::text,300::int),
                 ('30m'::text,1800::int)
               ) h(horizon,seconds)
              where r.created_at + (h.seconds * interval '1 second') <= $2
                and not exists (
                  select 1
                    from veto.signal_outcomes o
                   where o.signal_id=r.id and o.horizon=h.horizon
                )
              order by h.seconds asc,r.created_at desc,r.id desc
              limit $4
           ), priced as materialized (
             select d.*,future.event_ts as observed_at,
                    future.mid_price::double precision as future_price
               from due d
               join lateral (
                 select event_ts,mid_price
                   from veto.feature_snapshots f
                  where f.symbol=d.symbol
                    and f.event_ts >= d.due_at
                    and f.mid_price is not null
                  order by f.event_ts
                  limit 1
               ) future on true
           ), computed as materialized (
             select p.*,
                    ((p.future_price-p.entry_price)/p.entry_price*10000.0) as signed_move_bps,
                    abs((p.future_price-p.entry_price)/p.entry_price*10000.0) as abs_move_bps,
                    case
                      when lower(p.direction)='long'
                        then ((p.future_price-p.entry_price)/p.entry_price*10000.0)
                      when lower(p.direction)='short'
                        then -((p.future_price-p.entry_price)/p.entry_price*10000.0)
                      else null
                    end as directional_edge_bps,
                    case
                      when lower(p.direction)='long'
                        then p.future_price>p.entry_price
                      when lower(p.direction)='short'
                        then p.future_price<p.entry_price
                      else null
                    end as direction_correct
               from priced p
              where p.entry_price>0 and p.future_price>0
           ), inserted as (
             insert into veto.signal_outcomes(
               signal_id,horizon,observed_at,entry_price,future_price,
               signed_move_bps,abs_move_bps,directional_edge_bps,direction_correct
             )
             select id,horizon,observed_at,entry_price,future_price,
                    signed_move_bps,abs_move_bps,directional_edge_bps,direction_correct
               from computed
             on conflict(signal_id,horizon) do nothing
             returning signal_id,horizon
           ), facts as (
             insert into veto.calibration_outcome_facts(
               signal_id,horizon,observed_at,model_version,action,direction,regime,
               abs_move_bps,directional_edge_bps,direction_correct,
               order_flow_imbalance,microprice_edge_bps,depth_imbalance,
               cvd_price_divergence,venue_dislocation_bps,funding_z,oi_shock_z,
               liquidity_vacuum_z,quote_churn_z,volatility_shock_z,
               source_signal_created_at,materialized_at
             )
             select c.id,c.horizon,c.observed_at,$1,c.action,
                    case when lower(c.direction) in ('long','short','neutral')
                         then lower(c.direction) else 'neutral' end,
                    coalesce(c.evidence->>'regime','UNKNOWN'),
                    c.abs_move_bps,c.directional_edge_bps,c.direction_correct,
                    nullif(c.evidence#>>'{features,order_flow_imbalance}','')::double precision,
                    nullif(c.evidence#>>'{features,microprice_edge_bps}','')::double precision,
                    nullif(c.evidence#>>'{features,depth_imbalance}','')::double precision,
                    nullif(c.evidence#>>'{features,cvd_price_divergence}','')::double precision,
                    nullif(c.evidence#>>'{features,venue_dislocation_bps}','')::double precision,
                    nullif(c.evidence#>>'{features,funding_z}','')::double precision,
                    nullif(c.evidence#>>'{features,oi_shock_z}','')::double precision,
                    nullif(c.evidence#>>'{features,liquidity_vacuum_z}','')::double precision,
                    nullif(c.evidence#>>'{features,quote_churn_z}','')::double precision,
                    nullif(c.evidence#>>'{features,volatility_shock_z}','')::double precision,
                    c.created_at,now()
               from computed c
               join inserted i on i.signal_id=c.id and i.horizon=c.horizon
             on conflict(signal_id,horizon) do update set
               observed_at=excluded.observed_at,
               model_version=excluded.model_version,
               action=excluded.action,
               direction=excluded.direction,
               regime=excluded.regime,
               abs_move_bps=excluded.abs_move_bps,
               directional_edge_bps=excluded.directional_edge_bps,
               direction_correct=excluded.direction_correct,
               order_flow_imbalance=excluded.order_flow_imbalance,
               microprice_edge_bps=excluded.microprice_edge_bps,
               depth_imbalance=excluded.depth_imbalance,
               cvd_price_divergence=excluded.cvd_price_divergence,
               venue_dislocation_bps=excluded.venue_dislocation_bps,
               funding_z=excluded.funding_z,
               oi_shock_z=excluded.oi_shock_z,
               liquidity_vacuum_z=excluded.liquidity_vacuum_z,
               quote_churn_z=excluded.quote_churn_z,
               volatility_shock_z=excluded.volatility_shock_z,
               source_signal_created_at=excluded.source_signal_created_at,
               materialized_at=now()
             returning signal_id,horizon
           )
           select
             (select count(*)::int from inserted) as inserted_outcomes,
             (select count(*)::int from facts) as materialized_facts""",
        model_version,
        now,
        frontier_size,
        pair_batch_size,
    )
    if row is None:
        return 0, 0
    return int(row["inserted_outcomes"] or 0), int(row["materialized_facts"] or 0)


async def evaluate_due_signals(
    dsn: str,
    *,
    model_version: str = "tactical-v0.1",
    now: datetime | None = None,
) -> int:
    """Evaluate a bounded recent frontier of due shadow signals set-wise."""
    now = now or datetime.now(timezone.utc)
    conn = await open_connection(dsn)
    try:
        written, facts = await _materialize_due_outcomes(
            conn,
            model_version=model_version,
            now=now,
        )
        if written:
            print(
                f"shadow-outcome batch {model_version}: "
                f"outcomes={written} facts={facts}"
            )
        return written
    finally:
        await conn.close()


async def summarize_shadow(dsn: str, *, model_version: str = "tactical-v0.1") -> dict:
    conn = await open_connection(dsn)
    try:
        rows = await conn.fetch(
            """select s.action,s.direction,o.horizon,
                      count(*)::int as n,
                      avg(o.abs_move_bps) as mean_abs_move_bps,
                      avg(o.directional_edge_bps)
                        filter(where o.directional_edge_bps is not null)
                        as mean_directional_edge_bps,
                      avg(case when o.direction_correct then 1.0
                               when o.direction_correct=false then 0.0 end) as hit_rate
                 from veto.signal_observations s
                 join veto.signal_outcomes o on o.signal_id=s.id
                where s.model_version=$1
                group by s.action,s.direction,o.horizon
                order by s.action,s.direction,o.horizon""",
            model_version,
        )
        return {
            "model_version": model_version,
            "groups": [
                {
                    "action": r["action"],
                    "direction": r["direction"],
                    "horizon": r["horizon"],
                    "n": r["n"],
                    "mean_abs_move_bps": (
                        float(r["mean_abs_move_bps"])
                        if r["mean_abs_move_bps"] is not None else None
                    ),
                    "mean_directional_edge_bps": (
                        float(r["mean_directional_edge_bps"])
                        if r["mean_directional_edge_bps"] is not None else None
                    ),
                    "hit_rate": (
                        float(r["hit_rate"])
                        if r["hit_rate"] is not None else None
                    ),
                }
                for r in rows
            ],
        }
    finally:
        await conn.close()
