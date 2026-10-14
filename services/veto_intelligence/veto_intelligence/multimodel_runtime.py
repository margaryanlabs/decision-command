from __future__ import annotations

import asyncio
from dataclasses import dataclass
from datetime import datetime
from typing import Awaitable, Callable, Sequence

import asyncpg

from .adversarial_council import CouncilOpinion
from .multimodel_evidence import ModelEvidence
from .multimodel_pipeline import MultimodelPipelineResult, evaluate_multimodel_pipeline
from .multimodel_store import (
    load_recent_multimodel_evidence,
    persist_council_assessment,
    persist_disagreement_assessment,
    persist_multimodel_evidence,
)

MULTIMODEL_RUNTIME_VERSION = "multimodel-runtime-v2-rolling-consensus"
OPTIONAL_FRESHNESS_TIMEOUT_SECONDS = 3.0

PROVIDER_MAX_AGE_SECONDS = {
    "VETO_CORE": 120,
    "KRONOS": 15 * 60,
    "FINGPT": 2 * 60 * 60,
}


@dataclass(frozen=True, slots=True)
class MultimodelRuntimeInput:
    instrument_id: str
    observed_at: datetime
    evidence: tuple[ModelEvidence, ...]
    council_opinions: tuple[CouncilOpinion, ...] = ()


async def evaluate_and_persist_multimodel_runtime(
    pool: asyncpg.Pool,
    row: MultimodelRuntimeInput,
    *,
    required_providers: Sequence[str] = ("VETO_CORE",),
) -> MultimodelPipelineResult:
    """Persist current evidence, then assess the rolling set of still-fresh provider readings."""
    if not row.instrument_id.strip():
        raise ValueError("instrument_id is required")

    async with pool.acquire() as conn:
        async with conn.transaction():
            await persist_multimodel_evidence(
                conn,
                instrument_id=row.instrument_id,
                observed_at=row.observed_at,
                evidence=row.evidence,
            )
            rolling_evidence, source_evidence_ids = await load_recent_multimodel_evidence(
                conn,
                instrument_id=row.instrument_id,
                as_of=row.observed_at,
                max_age_seconds_by_provider=PROVIDER_MAX_AGE_SECONDS,
            )
            evidence_for_assessment = rolling_evidence or row.evidence
            result = evaluate_multimodel_pipeline(
                evidence_for_assessment,
                council_opinions=row.council_opinions,
                required_providers=required_providers,
            )
            await persist_disagreement_assessment(
                conn,
                instrument_id=row.instrument_id,
                observed_at=row.observed_at,
                assessment=result.disagreement,
                source_evidence_ids=source_evidence_ids,
            )
            if result.council is not None:
                await persist_council_assessment(
                    conn,
                    instrument_id=row.instrument_id,
                    observed_at=row.observed_at,
                    assessment=result.council,
                )
    # This projection is optional. Never hold the evidence transaction open while
    # refreshing provider freshness: the SQL function may scan a large history.
    # A timeout here must not roll back canonical evidence or assessments.
    try:
        async with asyncio.timeout(OPTIONAL_FRESHNESS_TIMEOUT_SECONDS):
            async with pool.acquire() as projection_conn:
                if await projection_conn.fetchval(
                    "select to_regprocedure('veto.refresh_multimodel_provider_freshness(text)')"
                ):
                    await projection_conn.execute(
                        "select veto.refresh_multimodel_provider_freshness($1)",
                        row.instrument_id,
                    )
    except asyncio.CancelledError:
        raise
    except (Exception, asyncio.TimeoutError) as exc:
        print(f"multimodel optional freshness projection degraded: {type(exc).__name__}")
    return result


async def multimodel_runtime_loop(
    pool: asyncpg.Pool,
    input_loader: Callable[[], Awaitable[Sequence[MultimodelRuntimeInput]]],
    *,
    interval_seconds: int = 15,
    required_providers: Sequence[str] = ("VETO_CORE",),
) -> None:
    """Optional loop that can be wired into the existing backend worker.

    Input collection is injected so V191 does not invent evidence or duplicate the
    canonical VETO feature/regime/admission producers. An empty loader result is a
    truthful no-op.
    """
    if interval_seconds <= 0:
        raise ValueError("interval_seconds must be positive")
    while True:
        try:
            rows = await input_loader()
            for row in rows:
                await evaluate_and_persist_multimodel_runtime(
                    pool,
                    row,
                    required_providers=required_providers,
                )
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            print(f"multimodel-runtime error: {exc}")
        await asyncio.sleep(interval_seconds)
