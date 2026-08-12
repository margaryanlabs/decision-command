from __future__ import annotations

from typing import Any

import asyncpg

from .venue_context import VENUE_HEALTH, VenueHealth, VenueHealthRegistry


async def load_venue_health(pool: asyncpg.Pool) -> list[dict[str, Any]]:
    async with pool.acquire() as conn:
        rows = await conn.fetch(
            """select venue,symbol,status,score,bad_streak,good_streak,failures,quarantines,reason
               from veto.venue_health_state"""
        )
    return [dict(row) for row in rows]


def restore_venue_health(rows: list[dict[str, Any]], registry: VenueHealthRegistry = VENUE_HEALTH) -> int:
    registry._rows.clear()
    for row in rows:
        venue = str(row["venue"])
        symbol = str(row["symbol"])
        registry._rows[(venue, symbol)] = VenueHealth(
            status=str(row.get("status") or "HEALTHY"),
            score=float(row.get("score") or 0.0),
            bad_streak=max(0, int(row.get("bad_streak") or 0)),
            good_streak=max(0, int(row.get("good_streak") or 0)),
            failures=max(0, int(row.get("failures") or 0)),
            quarantines=max(0, int(row.get("quarantines") or 0)),
            reason=str(row.get("reason") or ""),
        )
    return len(rows)


def snapshot_venue_health(registry: VenueHealthRegistry = VENUE_HEALTH) -> list[dict[str, Any]]:
    return [
        {
            "venue": venue,
            "symbol": symbol,
            "status": state.status,
            "score": state.score,
            "bad_streak": state.bad_streak,
            "good_streak": state.good_streak,
            "failures": state.failures,
            "quarantines": state.quarantines,
            "reason": state.reason,
        }
        for (venue, symbol), state in registry._rows.items()
    ]


async def persist_venue_health(pool: asyncpg.Pool, rows: list[dict[str, Any]]) -> int:
    if not rows:
        return 0
    async with pool.acquire() as conn:
        await conn.executemany(
            """insert into veto.venue_health_state(
                   venue,symbol,status,score,bad_streak,good_streak,failures,quarantines,reason,updated_at
               ) values($1,$2,$3,$4,$5,$6,$7,$8,$9,now())
               on conflict(venue,symbol) do update set
                   status=excluded.status,
                   score=excluded.score,
                   bad_streak=excluded.bad_streak,
                   good_streak=excluded.good_streak,
                   failures=excluded.failures,
                   quarantines=excluded.quarantines,
                   reason=excluded.reason,
                   updated_at=excluded.updated_at""",
            [
                (
                    row["venue"],
                    row["symbol"],
                    row["status"],
                    float(row["score"]),
                    int(row["bad_streak"]),
                    int(row["good_streak"]),
                    int(row["failures"]),
                    int(row["quarantines"]),
                    row["reason"],
                )
                for row in rows
            ],
        )
    return len(rows)
