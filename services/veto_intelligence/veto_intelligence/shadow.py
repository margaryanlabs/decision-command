from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

from .connection import open_connection

HORIZONS: dict[str, int] = {"5s": 5, "30s": 30, "5m": 300, "30m": 1800}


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


def score_forward_outcome(entry_price: float, future_price: float, direction: str | None) -> tuple[float, float, float | None, bool | None]:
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


async def evaluate_due_signals(dsn: str, *, model_version: str = "tactical-v0.1", now: datetime | None = None) -> int:
    """Evaluate only due, previously unevaluated shadow signals.

    A horizon uses the first feature snapshot at/after the requested time. This
    intentionally measures forward terminal return, not MFE/MAE. Those require
    scanning every snapshot inside the interval and are a later research layer.
    """
    now = now or datetime.now(timezone.utc)
    conn = await open_connection(dsn)
    written = 0
    try:
        rows = await conn.fetch(
            """
            select s.id::text as id, s.symbol, s.created_at, s.direction,
                   f.mid_price as entry_price
            from veto.signal_observations s
            join lateral (
              select mid_price
              from veto.feature_snapshots f
              where f.symbol=s.symbol
                and f.event_ts <= s.created_at
                and f.mid_price is not null
              order by f.event_ts desc
              limit 1
            ) f on true
            where s.model_version=$1
            order by s.created_at
            """,
            model_version,
        )
        for row in rows:
            entry = float(row["entry_price"] or 0)
            if entry <= 0:
                continue
            for label, seconds in HORIZONS.items():
                due_at = row["created_at"] + timedelta(seconds=seconds)
                if due_at > now:
                    continue
                exists = await conn.fetchval(
                    "select 1 from veto.signal_outcomes where signal_id=$1::uuid and horizon=$2",
                    row["id"], label,
                )
                if exists:
                    continue
                future = await conn.fetchrow(
                    """
                    select event_ts, mid_price
                    from veto.feature_snapshots
                    where symbol=$1 and event_ts >= $2 and mid_price is not null
                    order by event_ts
                    limit 1
                    """,
                    row["symbol"], due_at,
                )
                if not future or not future["mid_price"]:
                    continue
                future_price = float(future["mid_price"])
                signed, absolute, edge, correct = score_forward_outcome(entry, future_price, row["direction"])
                await conn.execute(
                    """
                    insert into veto.signal_outcomes(
                      signal_id,horizon,observed_at,entry_price,future_price,
                      signed_move_bps,abs_move_bps,directional_edge_bps,direction_correct
                    ) values($1::uuid,$2,$3,$4,$5,$6,$7,$8,$9)
                    on conflict(signal_id,horizon) do nothing
                    """,
                    row["id"], label, future["event_ts"], entry, future_price,
                    signed, absolute, edge, correct,
                )
                written += 1
        return written
    finally:
        await conn.close()


async def summarize_shadow(dsn: str, *, model_version: str = "tactical-v0.1") -> dict:
    conn = await open_connection(dsn)
    try:
        rows = await conn.fetch(
            """
            select s.action,s.direction,o.horizon,
                   count(*)::int as n,
                   avg(o.abs_move_bps) as mean_abs_move_bps,
                   avg(o.directional_edge_bps) filter (where o.directional_edge_bps is not null) as mean_directional_edge_bps,
                   avg(case when o.direction_correct then 1.0 when o.direction_correct=false then 0.0 end) as hit_rate
            from veto.signal_observations s
            join veto.signal_outcomes o on o.signal_id=s.id
            where s.model_version=$1
            group by s.action,s.direction,o.horizon
            order by s.action,s.direction,o.horizon
            """,
            model_version,
        )
        return {
            "model_version": model_version,
            "groups": [
                {
                    "action": r["action"], "direction": r["direction"], "horizon": r["horizon"], "n": r["n"],
                    "mean_abs_move_bps": float(r["mean_abs_move_bps"]) if r["mean_abs_move_bps"] is not None else None,
                    "mean_directional_edge_bps": float(r["mean_directional_edge_bps"]) if r["mean_directional_edge_bps"] is not None else None,
                    "hit_rate": float(r["hit_rate"]) if r["hit_rate"] is not None else None,
                }
                for r in rows
            ],
        }
    finally:
        await conn.close()
