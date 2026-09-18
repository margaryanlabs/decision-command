from __future__ import annotations

import json
from datetime import datetime, timezone
from typing import Iterable

import asyncpg

from .intelligence_collection_tasking import CollectionTaskPlan


async def _persist_v160_task(
    conn: asyncpg.Connection,
    *,
    mission_id: str,
    assessment_id: str,
    task: CollectionTaskPlan,
    evaluated_at: datetime,
) -> None:
    await conn.execute(
        """insert into veto.intelligence_collection_tasks(
             task_key,mission_id,requirement_id,assessment_id,family,task_kind,state,
             objective,reason,priority,desired_independent_lineages,current_independent_lineages,
             fresh_evidence_count,last_evaluated_at,satisfied_at,task_origin,research_version,
             stop_condition,details
           ) values(
             $1::uuid,$2::uuid,$3::uuid,$4::uuid,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14::timestamptz,
             case when $7='SATISFIED' then $14::timestamptz else null end,$15,$16,$17,$18::jsonb
           )
           on conflict(task_key) do update set
             assessment_id=excluded.assessment_id,
             family=excluded.family,
             task_kind=excluded.task_kind,
             state=excluded.state,
             objective=excluded.objective,
             reason=excluded.reason,
             priority=excluded.priority,
             desired_independent_lineages=excluded.desired_independent_lineages,
             current_independent_lineages=excluded.current_independent_lineages,
             fresh_evidence_count=excluded.fresh_evidence_count,
             task_origin=excluded.task_origin,
             research_version=excluded.research_version,
             stop_condition=excluded.stop_condition,
             details=excluded.details,
             last_evaluated_at=excluded.last_evaluated_at,
             satisfied_at=case
               when excluded.state='SATISFIED' then coalesce(veto.intelligence_collection_tasks.satisfied_at,excluded.last_evaluated_at)
               else null
             end""",
        task.task_key,
        mission_id,
        task.requirement_id,
        assessment_id,
        task.family,
        task.task_kind,
        task.state,
        task.objective,
        task.reason,
        task.priority,
        task.desired_independent_lineages,
        task.current_independent_lineages,
        task.fresh_evidence_count,
        evaluated_at,
        task.task_origin,
        task.research_version,
        task.stop_condition,
        json.dumps(task.details, sort_keys=True, separators=(",", ":")),
    )


async def _persist_legacy_collection_task(
    conn: asyncpg.Connection,
    *,
    mission_id: str,
    assessment_id: str,
    task: CollectionTaskPlan,
    evaluated_at: datetime,
) -> None:
    await conn.execute(
        """insert into veto.intelligence_collection_tasks(
             task_key,mission_id,requirement_id,assessment_id,family,task_kind,state,
             objective,reason,priority,desired_independent_lineages,current_independent_lineages,
             fresh_evidence_count,last_evaluated_at,satisfied_at
           ) values(
             $1::uuid,$2::uuid,$3::uuid,$4::uuid,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14::timestamptz,
             case when $7='SATISFIED' then $14::timestamptz else null end
           )
           on conflict(task_key) do update set
             assessment_id=excluded.assessment_id,
             family=excluded.family,
             task_kind=excluded.task_kind,
             state=excluded.state,
             objective=excluded.objective,
             reason=excluded.reason,
             priority=excluded.priority,
             desired_independent_lineages=excluded.desired_independent_lineages,
             current_independent_lineages=excluded.current_independent_lineages,
             fresh_evidence_count=excluded.fresh_evidence_count,
             last_evaluated_at=excluded.last_evaluated_at,
             satisfied_at=case
               when excluded.state='SATISFIED' then coalesce(veto.intelligence_collection_tasks.satisfied_at,excluded.last_evaluated_at)
               else null
             end""",
        task.task_key,
        mission_id,
        task.requirement_id,
        assessment_id,
        task.family,
        task.task_kind,
        task.state,
        task.objective,
        task.reason,
        task.priority,
        task.desired_independent_lineages,
        task.current_independent_lineages,
        task.fresh_evidence_count,
        evaluated_at,
    )


async def persist_collection_tasks(
    pool: asyncpg.Pool,
    *,
    mission_id: str,
    assessment_id: str,
    tasks: Iterable[CollectionTaskPlan],
    evaluated_at: datetime | None = None,
) -> None:
    evaluated_at = evaluated_at or datetime.now(timezone.utc)
    task_rows = tuple(tasks)
    active_keys = [task.task_key for task in task_rows]
    async with pool.acquire() as conn:
        try:
            async with conn.transaction():
                for task in task_rows:
                    await _persist_v160_task(
                        conn,
                        mission_id=mission_id,
                        assessment_id=assessment_id,
                        task=task,
                        evaluated_at=evaluated_at,
                    )
                await _retire_absent_tasks(conn, mission_id, evaluated_at, active_keys)
            return
        except asyncpg.UndefinedColumnError:
            # Worker-before-migration compatibility: retain the original V158
            # collection plan and defer autonomous research tasks until V160 is
            # installed. Never let a rollout erase the known-good tasking path.
            pass

        legacy_rows = tuple(
            task for task in task_rows
            if task.task_origin == "COLLECTION" and task.requirement_id is not None
        )
        legacy_keys = [task.task_key for task in legacy_rows]
        async with conn.transaction():
            for task in legacy_rows:
                await _persist_legacy_collection_task(
                    conn,
                    mission_id=mission_id,
                    assessment_id=assessment_id,
                    task=task,
                    evaluated_at=evaluated_at,
                )
            await _retire_absent_tasks(conn, mission_id, evaluated_at, legacy_keys)


async def _retire_absent_tasks(
    conn: asyncpg.Connection,
    mission_id: str,
    evaluated_at: datetime,
    active_keys: list[str],
) -> None:
    if active_keys:
        await conn.execute(
            """update veto.intelligence_collection_tasks
               set state='RETIRED',last_evaluated_at=$2
               where mission_id=$1::uuid and not(task_key=any($3::uuid[])) and state<>'RETIRED'""",
            mission_id,
            evaluated_at,
            active_keys,
        )
    else:
        await conn.execute(
            """update veto.intelligence_collection_tasks
               set state='RETIRED',last_evaluated_at=$2
               where mission_id=$1::uuid and state<>'RETIRED'""",
            mission_id,
            evaluated_at,
        )
