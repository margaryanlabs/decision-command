from __future__ import annotations

import json
from dataclasses import asdict
from datetime import datetime, timezone
from math import exp
from typing import Iterable

import asyncpg

from .intelligence_officer import (
    Evidence,
    Hypothesis,
    HypothesisStatus,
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
                    on conflict(mission_id,source,source_reference,observed_at,claim) do update set
                        confidence=excluded.confidence,
                        reliability=excluded.reliability,
                        provenance=excluded.provenance,
                        known_at=least(veto.intelligence_evidence.known_at,excluded.known_at)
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
                        evidence_id,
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

    async def load_recent_evidence(
        self,
        mission_id: str,
        *,
        since: datetime,
        limit: int = 1000,
    ) -> tuple[Evidence, ...]:
        """Rehydrate recent mission evidence and hypothesis edges.

        The assessment engine applies each item's half-life again at scoring
        time, so loading a wider bounded window does not make stale evidence
        artificially influential.
        """
        async with self.pool.acquire() as conn:
            rows = await conn.fetch(
                """with selected as (
                     select evidence_id,mission_id,family,claim,source,source_reference,
                            observed_at,polarity,confidence,reliability,half_life_seconds
                     from veto.intelligence_evidence
                     where mission_id=$1::uuid and observed_at >= $2
                     order by observed_at desc
                     limit $3
                   )
                   select e.*,
                     coalesce((select array_agg(x.hypothesis_id::text order by x.hypothesis_id::text)
                               from veto.intelligence_evidence_edges x
                               where x.evidence_id=e.evidence_id and x.relationship='SUPPORTS'),'{}'::text[]) as support_ids,
                     coalesce((select array_agg(x.hypothesis_id::text order by x.hypothesis_id::text)
                               from veto.intelligence_evidence_edges x
                               where x.evidence_id=e.evidence_id and x.relationship='CONTRADICTS'),'{}'::text[]) as contradict_ids
                   from selected e
                   order by e.observed_at desc""",
                mission_id,
                since,
                max(1, min(5000, int(limit))),
            )
        return tuple(
            Evidence(
                evidence_id=str(row["evidence_id"]),
                mission_id=str(row["mission_id"]),
                family=str(row["family"]),
                claim=str(row["claim"]),
                source=str(row["source"]),
                observed_at=row["observed_at"],
                polarity=float(row["polarity"]),
                confidence=float(row["confidence"]),
                reliability=float(row["reliability"]),
                half_life_seconds=float(row["half_life_seconds"]),
                hypothesis_ids=tuple(str(value) for value in (row["support_ids"] or ())),
                contradicts_hypothesis_ids=tuple(str(value) for value in (row["contradict_ids"] or ())),
                provenance=row["source_reference"],
            )
            for row in rows
        )

    async def update_requirement_collection_state(
        self,
        mission_id: str,
        evidence: Iterable[Evidence],
        *,
        supported_families: Iterable[str],
        now: datetime | None = None,
    ) -> None:
        """Mark each Priority Intelligence Requirement SATISFIED/OPEN/BLOCKED.

        BLOCKED means no configured collector can currently provide any family
        requested by the requirement. OPEN means a collector exists but fresh
        evidence is not yet sufficient. Missing data is never negative evidence.
        """
        now = now or datetime.now(timezone.utc)
        evidence_rows = tuple(evidence)
        capabilities = {value for value in supported_families if value}
        async with self.pool.acquire() as conn:
            rows = await conn.fetch(
                """select requirement_id::text,evidence_families,status
                   from veto.intelligence_requirements
                   where mission_id=$1::uuid
                   order by created_at,requirement_id""",
                mission_id,
            )
            async with conn.transaction():
                for row in rows:
                    if row["status"] == "RETIRED":
                        continue
                    requested = {str(value) for value in (row["evidence_families"] or ()) if value}
                    fresh = []
                    for item in evidence_rows:
                        if item.family not in requested:
                            continue
                        age=max(0.0,(now-item.observed_at).total_seconds())
                        freshness=exp(-0.6931471805599453*age/item.half_life_seconds)
                        if item.confidence*item.reliability*freshness >= 0.04:
                            fresh.append(item)
                    observed_families=sorted({item.family for item in fresh})
                    if fresh:
                        status="SATISFIED"
                        note=f"{len(fresh)} fresh evidence item(s) observed across {', '.join(observed_families)}"
                    else:
                        available=sorted(requested & capabilities)
                        unavailable=sorted(requested - capabilities)
                        if not available:
                            status="BLOCKED"
                            note="no configured collector for required family/families: " + ", ".join(sorted(requested))
                        else:
                            status="OPEN"
                            note="collector available but no sufficiently fresh evidence yet: " + ", ".join(available)
                            if unavailable:
                                note += "; unsupported companion family/families: " + ", ".join(unavailable)
                    await conn.execute(
                        """update veto.intelligence_requirements
                           set status=$2,collection_note=$3,fresh_evidence_count=$4,
                               observed_families=$5,last_evaluated_at=$6
                           where requirement_id=$1::uuid""",
                        row["requirement_id"],
                        status,
                        note,
                        len(fresh),
                        observed_families,
                        now,
                    )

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
            async with conn.transaction():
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

                for row in assessment.hypothesis_assessments:
                    await conn.execute(
                        "update veto.intelligence_hypotheses set status=$2 where hypothesis_id=$1::uuid",
                        row.hypothesis_id,
                        row.status.value,
                    )

                for lead in assessment.leads:
                    await conn.execute(
                        """insert into veto.intelligence_leads(
                             mission_id,assessment_id,title,rationale,severity,novelty,evidence_ids,decision_impact
                           ) values($1::uuid,$2::uuid,$3,$4,$5,$6,
                             array(select value::uuid from unnest($7::text[]) value),$8)""",
                        assessment.mission_id,
                        assessment_id,
                        lead.title,
                        lead.rationale,
                        lead.severity,
                        lead.novelty,
                        list(lead.evidence_ids),
                        lead.decision_impact.value,
                    )

                if assessment.red_team_case:
                    contradiction_ids = tuple(dict.fromkeys(
                        evidence_id
                        for row in assessment.hypothesis_assessments
                        for evidence_id in row.contradicting_evidence
                    ))
                    contested = any(row.status is HypothesisStatus.CONTESTED for row in assessment.hypothesis_assessments)
                    close_competition = False
                    ranked = sorted(assessment.hypothesis_assessments, key=lambda row: row.posterior_score, reverse=True)
                    if len(ranked) >= 2:
                        close_competition = ranked[0].posterior_score - ranked[1].posterior_score <= 0.12
                    if contested and close_competition:
                        disagreement = "CRITICAL"
                    elif contested or close_competition:
                        disagreement = "HIGH"
                    elif contradiction_ids:
                        disagreement = "MODERATE"
                    else:
                        disagreement = "LOW"
                    strongest_counter = ranked[1].hypothesis_id if len(ranked) >= 2 else None
                    await conn.execute(
                        """insert into veto.red_team_assessments(
                             assessment_id,challenge,strongest_counter_hypothesis,
                             contradictory_evidence_ids,disagreement_level,confidence
                           ) values($1::uuid,$2,$3,
                             array(select value::uuid from unnest($4::text[]) value),$5,$6)""",
                        assessment_id,
                        assessment.red_team_case,
                        strongest_counter,
                        list(contradiction_ids),
                        disagreement,
                        assessment.confidence,
                    )
        return str(assessment_id)
