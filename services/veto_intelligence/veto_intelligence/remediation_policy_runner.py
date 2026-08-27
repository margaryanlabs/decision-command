from __future__ import annotations

import asyncio
import json

import asyncpg

from .remediation_policy_challenger import PolicyArm, compare_policy_arms


async def _exists(conn: asyncpg.Connection, name: str) -> bool:
    return bool(await conn.fetchval("select to_regclass($1)", name))


async def recompute_remediation_policy_comparisons(pool: asyncpg.Pool) -> int:
    async with pool.acquire() as conn:
        required = (
            "veto.enterprise_remediation_policy_registry",
            "veto.enterprise_remediation_policy_comparisons",
            "veto.enterprise_remediation_effectiveness",
        )
        if not all([await _exists(conn, name) for name in required]):
            return 0

        problem_classes = await conn.fetch(
            """select distinct problem_class
               from veto.enterprise_remediation_policy_registry
               where enabled=true"""
        )
        written = 0
        for row in problem_classes:
            problem_class = str(row["problem_class"])
            champion_id = await conn.fetchval(
                """select playbook_id from veto.enterprise_remediation_policy_registry
                   where problem_class=$1 and role='CHAMPION' and enabled=true limit 1""",
                problem_class,
            )
            if not champion_id:
                continue
            challengers = await conn.fetch(
                """select playbook_id from veto.enterprise_remediation_policy_registry
                   where problem_class=$1 and role='CHALLENGER' and enabled=true""",
                problem_class,
            )
            champion_stats = await _stats(conn, str(champion_id))
            for challenger in challengers:
                challenger_id = str(challenger["playbook_id"])
                challenger_stats = await _stats(conn, challenger_id)
                comparison = compare_policy_arms(champion_stats, challenger_stats)
                signature = (
                    problem_class,
                    str(champion_id),
                    challenger_id,
                    champion_stats.evaluated_cases,
                    challenger_stats.evaluated_cases,
                    comparison.status,
                    comparison.effectiveness_delta,
                    comparison.regression_delta,
                    comparison.recovery_hours_delta,
                )
                duplicate = await conn.fetchval(
                    """select 1 from veto.enterprise_remediation_policy_comparisons
                       where problem_class=$1 and champion_playbook_id=$2 and challenger_playbook_id=$3
                         and champion_cases=$4 and challenger_cases=$5 and status=$6
                         and effectiveness_delta is not distinct from $7
                         and regression_delta is not distinct from $8
                         and recovery_hours_delta is not distinct from $9
                       order by generated_at desc limit 1""",
                    *signature,
                )
                if duplicate:
                    continue
                await conn.execute(
                    """insert into veto.enterprise_remediation_policy_comparisons(
                         problem_class,champion_playbook_id,challenger_playbook_id,
                         champion_cases,challenger_cases,status,effectiveness_delta,
                         regression_delta,recovery_hours_delta,reasons,methodology_version)
                       values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11)""",
                    problem_class,
                    str(champion_id),
                    challenger_id,
                    champion_stats.evaluated_cases,
                    challenger_stats.evaluated_cases,
                    comparison.status,
                    comparison.effectiveness_delta,
                    comparison.regression_delta,
                    comparison.recovery_hours_delta,
                    json.dumps(list(comparison.reasons)),
                    comparison.methodology_version,
                )
                written += 1
        return written


async def _stats(conn: asyncpg.Connection, playbook_id: str) -> PolicyArm:
    row = await conn.fetchrow(
        """select
             count(*) filter(where horizon_hours=720 and evidence_complete) as n,
             case when count(*) filter(where horizon_hours=720 and evidence_complete)>0 then
               count(*) filter(where horizon_hours=720 and evidence_complete and status in ('EFFECTIVE','PARTIALLY_EFFECTIVE'))::numeric /
               count(*) filter(where horizon_hours=720 and evidence_complete) end as effectiveness_rate,
             case when count(*) filter(where horizon_hours=720 and evidence_complete)>0 then
               count(*) filter(where horizon_hours=720 and evidence_complete and status='REGRESSED')::numeric /
               count(*) filter(where horizon_hours=720 and evidence_complete) end as regression_rate,
             percentile_cont(0.5) within group(order by recovery_hours)
               filter(where horizon_hours=720 and evidence_complete and recovery_hours is not null) as median_recovery_hours
           from veto.enterprise_remediation_effectiveness
           where playbook_id=$1""",
        playbook_id,
    )
    return PolicyArm(
        playbook_id=playbook_id,
        evaluated_cases=int(row["n"] or 0),
        effectiveness_rate=None if row["effectiveness_rate"] is None else float(row["effectiveness_rate"]),
        regression_rate=None if row["regression_rate"] is None else float(row["regression_rate"]),
        median_recovery_hours=None if row["median_recovery_hours"] is None else float(row["median_recovery_hours"]),
    )


async def remediation_policy_loop(pool: asyncpg.Pool, *, interval_seconds: int = 21600) -> None:
    while True:
        try:
            await recompute_remediation_policy_comparisons(pool)
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            print(f"remediation-policy error: {type(exc).__name__}: {exc}")
        await asyncio.sleep(interval_seconds)
