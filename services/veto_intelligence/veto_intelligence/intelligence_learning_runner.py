from __future__ import annotations

import asyncio
from datetime import datetime, timezone

import asyncpg

from .intelligence_memory import IntelligenceOutcome, summarize_source_performance
from .intelligence_outcome_repository import persist_source_performance


async def recompute_intelligence_source_performance(
    pool: asyncpg.Pool,
    *,
    minimum_sample: int = 20,
) -> tuple:
    async with pool.acquire() as conn:
        rows = await conn.fetch(
            """select ios.source, io.assessment_id::text, io.classification,
                      coalesce(io.materiality,0)::float as materiality,
                      io.source_lead_time_seconds::float as lead_time_seconds
               from veto.intelligence_outcomes io
               join veto.intelligence_outcome_sources ios on ios.outcome_id=io.outcome_id
               order by io.observed_at"""
        )
        observations = [
            IntelligenceOutcome(
                assessment_id=row["assessment_id"],
                source=row["source"],
                classification=row["classification"],
                materiality=float(row["materiality"]),
                lead_time_seconds=None if row["lead_time_seconds"] is None else float(row["lead_time_seconds"]),
                changed_decision=row["classification"] in {"DECISION_CHANGING", "PREVENTED_LOSS", "MISSED_OPPORTUNITY"},
            )
            for row in rows
        ]
        performance = summarize_source_performance(observations, minimum_sample=minimum_sample)
        await persist_source_performance(
            conn,
            performance,
            computed_at=datetime.now(timezone.utc),
        )
    return performance


async def intelligence_learning_loop(
    pool: asyncpg.Pool,
    *,
    interval_seconds: int = 3600,
    minimum_sample: int = 20,
    startup_delay_seconds: int = 600,
) -> None:
    if startup_delay_seconds < 0:
        raise ValueError("startup_delay_seconds must be non-negative")
    if startup_delay_seconds:
        await asyncio.sleep(startup_delay_seconds)
    while True:
        try:
            await recompute_intelligence_source_performance(pool, minimum_sample=minimum_sample)
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            # FIO is feature-gated. Runtime learning failures cannot stop the
            # market collector or Decision Firewall.
            print(f"fio-learning error: {exc}")
        await asyncio.sleep(interval_seconds)
