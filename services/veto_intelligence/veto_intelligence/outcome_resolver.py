from __future__ import annotations

from dataclasses import replace
from datetime import datetime, timedelta, timezone

from .admission_replay import AdmissionSnapshot
from .connection import open_connection


def forward_return_bps(entry_price: float, future_price: float) -> float:
    if entry_price <= 0 or future_price <= 0:
        raise ValueError("prices must be positive")
    return (future_price - entry_price) / entry_price * 10_000.0


async def resolve_snapshot_outcome(
    dsn: str,
    snapshot: AdmissionSnapshot,
    *,
    horizon_seconds: int = 300,
    max_delay_seconds: int = 60,
) -> AdmissionSnapshot | None:
    """Attach an observed forward return to an immutable admission snapshot.

    The resolver uses the first market observation at or after the requested
    horizon, bounded by max_delay_seconds. It never executes or simulates a trade.
    """
    if horizon_seconds <= 0:
        raise ValueError("horizon_seconds must be positive")
    if max_delay_seconds < 0:
        raise ValueError("max_delay_seconds must be non-negative")
    event_ts = datetime.fromisoformat(snapshot.event_ts.replace("Z", "+00:00"))
    if event_ts.tzinfo is None:
        event_ts = event_ts.replace(tzinfo=timezone.utc)
    target_ts = event_ts + timedelta(seconds=horizon_seconds)
    end_ts = target_ts + timedelta(seconds=max_delay_seconds)

    conn = await open_connection(dsn)
    try:
        entry = await conn.fetchrow(
            """
            select mid_price from veto.feature_snapshots
            where symbol=$1 and event_ts <= $2
              and event_ts >= $2 - interval '30 seconds' and mid_price > 0
            order by event_ts desc limit 1
            """,
            snapshot.symbol,
            event_ts,
        )
        future = await conn.fetchrow(
            """
            select mid_price from veto.feature_snapshots
            where symbol=$1 and event_ts >= $2 and event_ts <= $3 and mid_price is not null
            order by event_ts asc limit 1
            """,
            snapshot.symbol,
            target_ts,
            end_ts,
        )
        if not entry or not future or not entry["mid_price"] or not future["mid_price"]:
            return None
        observed = forward_return_bps(float(entry["mid_price"]), float(future["mid_price"]))
        return replace(snapshot, forward_return_bps=round(observed, 4))
    finally:
        await conn.close()
