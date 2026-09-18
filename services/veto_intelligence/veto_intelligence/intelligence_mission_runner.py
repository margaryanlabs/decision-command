from __future__ import annotations

import asyncio
from datetime import timezone

import asyncpg

from .intelligence_mission_planner import plan_mission
from .intelligence_officer import IntelligenceMission, MissionPriority
from .intelligence_repository import IntelligenceRepository


async def plan_pending_missions(pool: asyncpg.Pool, *, limit: int = 20) -> int:
    async with pool.acquire() as conn:
        rows = await conn.fetch(
            """select m.mission_id::text,m.target,m.objective,m.horizon,m.priority,
                      m.capital_context,m.user_thesis,m.created_at
               from veto.intelligence_missions m
               where m.status='ACTIVE'
                 and (
                   not exists(
                     select 1 from veto.intelligence_requirements r
                     where r.mission_id=m.mission_id
                   )
                   or not exists(
                     select 1 from veto.intelligence_hypotheses h
                     where h.mission_id=m.mission_id and h.retired_at is null
                   )
                 )
               order by m.created_at
               limit $1""",
            limit,
        )
    if not rows:
        return 0

    repo = IntelligenceRepository(pool)
    planned = 0
    for row in rows:
        capital_context = row["capital_context"] or {}
        mission = IntelligenceMission(
            mission_id=row["mission_id"],
            target=row["target"],
            objective=row["objective"],
            horizon=row["horizon"],
            priority=MissionPriority(row["priority"]),
            created_at=row["created_at"].astimezone(timezone.utc),
            capital_context=capital_context.get("description") if isinstance(capital_context, dict) else None,
            user_thesis=row["user_thesis"],
        )
        try:
            plan = plan_mission(mission)
        except ValueError as exc:
            # Unsupported targets stay visible but are not silently guessed.
            print(f"fio-mission planner skipped {mission.target}: {exc}")
            continue
        await repo.upsert_requirements(plan.requirements)
        await repo.upsert_hypotheses(plan.hypotheses)
        planned += 1
    return planned


async def intelligence_mission_loop(pool: asyncpg.Pool, *, interval_seconds: int = 10) -> None:
    while True:
        try:
            await plan_pending_missions(pool)
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            print(f"fio-mission-planner error: {exc}")
        await asyncio.sleep(interval_seconds)
