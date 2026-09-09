from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

from .calibration_facts import upsert_calibration_fact
from .connection import open_connection

HORIZONS: dict[str, int] = {"5s": 5, "30s": 30, "5m": 300, "30m": 1800}
SHADOW_FRONTIER_SIZE = 120
SHADOW_BATCH_SIZE = 50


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


async def evaluate_due_signals(
    dsn: str,
    *,
    model_version: str = "tactical-v0.1",
    now: datetime | None = None,
) -> int:
    """Evaluate a bounded recent frontier of due shadow signals.

    Freshness recovery is intentionally prioritized over replaying a multi-day backlog in
    the live worker. Historical repair can run separately after new outcomes are flowing.
    """
    now = now or datetime.now(timezone.utc)
    conn = await open_connection(dsn)
    written = 0
    try:
        rows = await _due_signal_frontier(
            conn,
            model_version=model_version,
            now=now,
        )
        facts_available = bool(
            await conn.fetchval("select to_regclass('veto.calibration_outcome_facts')")
        )
        for row in rows:
            entry = float(row["entry_price"] or 0)
            if entry <= 0:
                continue
            for label, seconds in HORIZONS.items():
                due_at = row["created_at"] + timedelta(seconds=seconds)
                if due_at > now:
                    continue

                outcome = await conn.fetchrow(
                    """select observed_at,abs_move_bps,directional_edge_bps,direction_correct
                         from veto.signal_outcomes
                        where signal_id=$1::uuid and horizon=$2""",
                    row["id"],
                    label,
                )
                if outcome is None:
                    future = await conn.fetchrow(
                        """select event_ts,mid_price
                             from veto.feature_snapshots
                            where symbol=$1 and event_ts >= $2 and mid_price is not null
                            order by event_ts
                            limit 1""",
                        row["symbol"],
                        due_at,
                    )
                    if not future or not future["mid_price"]:
                        continue
                    future_price = float(future["mid_price"])
                    signed, absolute, edge, correct = score_forward_outcome(
                        entry,
                        future_price,
                        row["direction"],
                    )
                    status = await conn.execute(
                        """insert into veto.signal_outcomes(
                             signal_id,horizon,observed_at,entry_price,future_price,
                             signed_move_bps,abs_move_bps,directional_edge_bps,
                             direction_correct
                           ) values($1::uuid,$2,$3,$4,$5,$6,$7,$8,$9)
                           on conflict(signal_id,horizon) do nothing""",
                        row["id"],
                        label,
                        future["event_ts"],
                        entry,
                        future_price,
                        signed,
                        absolute,
                        edge,
                        correct,
                    )
                    if status.endswith("1"):
                        written += 1
                    outcome = await conn.fetchrow(
                        """select observed_at,abs_move_bps,directional_edge_bps,direction_correct
                             from veto.signal_outcomes
                            where signal_id=$1::uuid and horizon=$2""",
                        row["id"],
                        label,
                    )

                if facts_available and outcome is not None:
                    await upsert_calibration_fact(
                        conn,
                        signal_id=row["id"],
                        horizon=label,
                        observed_at=outcome["observed_at"],
                        model_version=model_version,
                        action=str(row["action"] or "UNKNOWN"),
                        direction=row["direction"],
                        evidence=row["evidence"],
                        abs_move_bps=(
                            None
                            if outcome["abs_move_bps"] is None
                            else float(outcome["abs_move_bps"])
                        ),
                        directional_edge_bps=(
                            None
                            if outcome["directional_edge_bps"] is None
                            else float(outcome["directional_edge_bps"])
                        ),
                        direction_correct=outcome["direction_correct"],
                        source_signal_created_at=row["created_at"],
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
