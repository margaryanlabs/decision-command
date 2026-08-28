from __future__ import annotations

import json
from datetime import datetime, timezone

import asyncpg

from .intelligence_corroboration import SourceIndependenceReport


async def persist_source_independence(
    pool: asyncpg.Pool,
    *,
    assessment_id: str,
    mission_id: str,
    report: SourceIndependenceReport,
    methodology_version: str,
    computed_at: datetime | None = None,
) -> None:
    """Persist the lineage audit separately from the immutable assessment."""
    computed_at = computed_at or datetime.now(timezone.utc)
    lineage_counts = [
        {"lineage": lineage, "evidence_count": count}
        for lineage, count in report.lineage_counts
    ]
    async with pool.acquire() as conn:
        await conn.execute(
            """insert into veto.intelligence_source_independence(
                 assessment_id,mission_id,computed_at,methodology_version,
                 fresh_evidence_count,nominal_channels,independent_lineages,
                 effective_lineages,independence_score,max_lineage_share,status,lineage_counts
               ) values(
                 $1::uuid,$2::uuid,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb
               )
               on conflict(assessment_id) do update set
                 computed_at=excluded.computed_at,
                 methodology_version=excluded.methodology_version,
                 fresh_evidence_count=excluded.fresh_evidence_count,
                 nominal_channels=excluded.nominal_channels,
                 independent_lineages=excluded.independent_lineages,
                 effective_lineages=excluded.effective_lineages,
                 independence_score=excluded.independence_score,
                 max_lineage_share=excluded.max_lineage_share,
                 status=excluded.status,
                 lineage_counts=excluded.lineage_counts""",
            assessment_id,
            mission_id,
            computed_at,
            methodology_version,
            report.fresh_evidence_count,
            report.nominal_channels,
            report.independent_lineages,
            report.effective_lineages,
            report.independence_score,
            report.max_lineage_share,
            report.status,
            json.dumps(lineage_counts),
        )
