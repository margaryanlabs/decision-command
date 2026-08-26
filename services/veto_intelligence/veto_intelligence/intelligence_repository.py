from __future__ import annotations

import json
from dataclasses import asdict
from datetime import datetime
from typing import Iterable

import asyncpg

from .intelligence_officer import (
    Evidence,
    Hypothesis,
    IntelligenceAssessment,
    IntelligenceMission,
    IntelligenceRequirement,
)


class IntelligenceRepository:
    """Persistence boundary for VETO Financial Intelligence Officer.

    Raw/high-frequency market data stays in ClickHouse. This repository stores
    bounded mission, evidence lineage and assessment records in Postgres.
    """

    def __init__(self, pool: asyncpg.Pool):
        self.pool = pool

    async def create_mission(self, mission: IntelligenceMission) -> str:
        async with self.pool.acquire() as conn:
            value = await conn.fetchval(
                """insert into veto.intelligence_missions(
                    mission_id,target,objective,horizon,priority,capital_context,user_thesis,created_at,updated_at
                ) values($1::uuid,$2,$3,$4,$5,$6::jsonb,$7,$8,$8)
                on conflict(mission_id) do update set
                    target=excluded.target,objective=excluded.objective,horizon=excluded.horizon,
                    priority=excluded.priority,capital_context=excluded.capital_context,
                    user_thesis=excluded.user_thesis,updated_at=now()
                returning mission_id::text""",
                mission.mission_id,
                mission.target,
                mission.objective,
                mission.horizon,
                mission.priority.value,
                json.dumps({"description": mission.capital_context} if mission.capital_context else {}),
                mission.user_thesis,
                mission.created_at,
            )
        return str(value)

    async def upsert_requirements(self, requirements: Iterable[IntelligenceRequirement]) -> None:
        rows = list(requirements)
        if not rows:
            return
        async with self.pool.acquire() as conn:
            async with conn.transaction():
                for row in rows:
                    await conn.execute(
                        """insert into veto.intelligence_requirements(
                            requirement_id,mission_id,question,evidence_families,materiality
                        ) values($1::uuid,$2::uuid,$3,$4,$5)
                        on conflict(requirement_id) do update set
                            question=excluded.question,evidence_families=excluded.evidence_families,
                            materiality=excluded.materiality""",
                        row.requirement_id,
                        row.mission_id,
                        row.question,
                        list(row.evidence_families),
                        row.materiality,
                    )

    async def upsert_hypotheses(self, hypotheses: Iterable[Hypothesis]) -> None:
        rows = list(hypotheses)
        if not rows:
            return
        async with self.pool.acquire() as conn:
            async with conn.transaction():
                for row in rows:
                    await conn.execute(
                        """insert into veto.intelligence_hypotheses(
                            hypothesis_id,mission_id,statement,expected_if_true,expected_if_false,prior
                        ) values($1::uuid,$2::uuid,$3,$4,$5,$6)
                        on conflict(hypothesis_id) do update set
                            statement=excluded.statement,expected_if_true=excluded.expected_if_true,
                            expected_if_false=excluded.expected_if_false,prior=excluded.prior""",
                        row.hypothesis_id,
                        row.mission_id,
                        row.statement,
                        list(row.expected_if_true),
                        list(row.expected_if_false),
                        row.prior,
                    )

    async def add_evidence(self, evidence: Evidence, *, known_at: datetime | None = None) -> str:
        known_at = known_at or evidence.observed_at
        async with self.pool.acquire() as conn:
            async with conn.transaction():
                evidence_id = await conn.fetchval(
                    """insert into veto.intelligence_evidence(
                        evidence_id,mission_id,family,claim,source,source_reference,
                        observed_at,known_at,polarity,confidence,reliability,half_life_seconds,provenance
                    ) values($1::uuid,$2::uuid,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb)
                    on conflict(evidence_id) do update set
                        claim=excluded.claim,confidence=excluded.confidence,
                        reliability=excluded.reliability,provenance=excluded.provenance
                    returning evidence_id::text""",
                    evidence.evidence_id,
                    evidence.mission_id,
                    evidence.family,
                    evidence.claim,
                    evidence.source,
                    evidence.provenance,
                    evidence.observed_at,
                    known_at,
                    evidence.polarity,
                    evidence.confidence,
                    evidence.reliability,
                    evidence.half_life_seconds,
                    json.dumps({"reference": evidence.provenance} if evidence.provenance else {}),
                )
                for hypothesis_id in evidence.hypothesis_ids:
                    await conn.execute(
                        """insert into veto.intelligence_evidence_edges(evidence_id,hypothesis_id,relationship)
                        values($1::uuid,$2::uuid,'SUPPORTS') on conflict do nothing""",
                        evidence.evidence_id,
                        hypothesis_id,
                    )
                for hypothesis_id in evidence.contradicts_hypothesis_ids:
                    await conn.execute(
                        """insert into veto.intelligence_evidence_edges(evidence_id,hypothesis_id,relationship)
                        values($1::uuid,$2::uuid,'CONTRADICTS') on conflict do nothing""",
                        evidence.evidence_id,
                        hypothesis_id,
                    )
        return str(evidence_id)

    async def persist_assessment(
        self,
        assessment: IntelligenceAssessment,
        *,
        model_version: str,
        methodology_version: str = "fio-v1",
        decision_id: str | None = None,
    ) -> str:
        hypothesis_payload = [
            {
                **asdict(row),
                "status": row.status.value,
            }
            for row in assessment.hypothesis_assessments
        ]
        async with self.pool.acquire() as conn:
            assessment_id = await conn.fetchval(
                """insert into veto.intelligence_assessments(
                    mission_id,generated_at,model_version,methodology_version,
                    overall_coverage,confidence,warning_state,decision_impact,fail_closed,
                    critical_findings,key_unknowns,hypothesis_assessments,red_team_case,decision_id
                ) values($1::uuid,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11::jsonb,$12::jsonb,$13,$14::uuid)
                returning assessment_id::text""",
                assessment.mission_id,
                assessment.generated_at,
                model_version,
                methodology_version,
                assessment.overall_coverage,
                assessment.confidence,
                assessment.warning_state.value,
                assessment.decision_impact.value,
                assessment.fail_closed,
                json.dumps(list(assessment.critical_findings)),
                json.dumps(list(assessment.key_unknowns)),
                json.dumps(hypothesis_payload, default=str),
                assessment.red_team_case,
                decision_id,
            )
        return str(assessment_id)
