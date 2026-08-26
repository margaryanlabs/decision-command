from __future__ import annotations

import json
from dataclasses import dataclass
from datetime import datetime
from typing import Iterable

import asyncpg

from .intelligence_memory import IntelligenceOutcome, SourceIntelligencePerformance
from .unknown_unknown import UnknownUnknownLead


@dataclass(frozen=True, slots=True)
class OutcomeSourceContribution:
    source: str
    contribution_weight: float
    evidence_ids: tuple[str, ...] = ()
    earliest_known_at: datetime | None = None

    def __post_init__(self) -> None:
        if not 0.0 <= self.contribution_weight <= 1.0:
            raise ValueError("contribution_weight must be in [0, 1]")


async def persist_intelligence_outcome(
    connection: asyncpg.Connection,
    *,
    assessment_id: str,
    horizon: str,
    observed_at: datetime,
    classification: str,
    materiality: float | None,
    market_outcome: dict[str, object] | None = None,
    decision_outcome_id: str | None = None,
    source_lead_time_seconds: float | None = None,
    notes: str | None = None,
    sources: Iterable[OutcomeSourceContribution] = (),
) -> str:
    async with connection.transaction():
        outcome_id = await connection.fetchval(
            """insert into veto.intelligence_outcomes(
                assessment_id,horizon,observed_at,classification,market_outcome,
                decision_outcome_id,materiality,source_lead_time_seconds,notes
            ) values($1::uuid,$2,$3,$4,$5::jsonb,$6::uuid,$7,$8,$9)
            on conflict(assessment_id,horizon) do update set
                observed_at=excluded.observed_at,
                classification=excluded.classification,
                market_outcome=excluded.market_outcome,
                decision_outcome_id=excluded.decision_outcome_id,
                materiality=excluded.materiality,
                source_lead_time_seconds=excluded.source_lead_time_seconds,
                notes=excluded.notes
            returning outcome_id::text""",
            assessment_id,
            horizon,
            observed_at,
            classification,
            json.dumps(market_outcome or {}, separators=(",", ":"), default=str),
            decision_outcome_id,
            materiality,
            source_lead_time_seconds,
            notes,
        )
        for row in sources:
            await connection.execute(
                """insert into veto.intelligence_outcome_sources(
                    outcome_id,source,contribution_weight,earliest_known_at,evidence_ids
                ) values($1::uuid,$2,$3,$4,$5::uuid[])
                on conflict(outcome_id,source) do update set
                    contribution_weight=excluded.contribution_weight,
                    earliest_known_at=excluded.earliest_known_at,
                    evidence_ids=excluded.evidence_ids""",
                outcome_id,
                row.source,
                row.contribution_weight,
                row.earliest_known_at,
                list(row.evidence_ids),
            )
    return str(outcome_id)


async def persist_source_performance(
    connection: asyncpg.Connection,
    rows: Iterable[SourceIntelligencePerformance],
    *,
    computed_at: datetime,
    methodology_version: str = "intelligence-memory-v1",
) -> None:
    async with connection.transaction():
        for row in rows:
            sample_status = "OBSERVED" if row.reliability_score is not None else "INSUFFICIENT"
            await connection.execute(
                """insert into veto.intelligence_source_performance(
                    source,computed_at,methodology_version,n,useful_rate,false_alarm_rate,
                    decision_change_rate,prevented_loss_rate,missed_opportunity_rate,
                    mean_materiality,mean_lead_time_seconds,reliability_score,sample_status,details
                ) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'{}'::jsonb)
                on conflict(source) do update set
                    computed_at=excluded.computed_at,
                    methodology_version=excluded.methodology_version,
                    n=excluded.n,
                    useful_rate=excluded.useful_rate,
                    false_alarm_rate=excluded.false_alarm_rate,
                    decision_change_rate=excluded.decision_change_rate,
                    prevented_loss_rate=excluded.prevented_loss_rate,
                    missed_opportunity_rate=excluded.missed_opportunity_rate,
                    mean_materiality=excluded.mean_materiality,
                    mean_lead_time_seconds=excluded.mean_lead_time_seconds,
                    reliability_score=excluded.reliability_score,
                    sample_status=excluded.sample_status""",
                row.source,
                computed_at,
                methodology_version,
                row.n,
                row.useful_rate,
                row.false_alarm_rate,
                row.decision_change_rate,
                row.prevented_loss_rate,
                row.missed_opportunity_rate,
                row.mean_materiality,
                row.mean_lead_time_seconds,
                row.reliability_score,
                sample_status,
            )


async def persist_unknown_unknown_lead(
    connection: asyncpg.Connection,
    *,
    target: str,
    observed_at: datetime,
    lead: UnknownUnknownLead,
    mission_id: str | None = None,
) -> str:
    state = "OPEN" if lead.publishable else "RESEARCH"
    value = await connection.fetchval(
        """insert into veto.unknown_unknown_leads(
            mission_id,target,observed_at,methodology_version,score,novelty,severity,
            affected_features,affected_families,relationship_breaks,reasons,publishable,state
        ) values($1::uuid,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
        returning lead_id::text""",
        mission_id,
        target,
        observed_at,
        lead.methodology_version,
        lead.score,
        lead.novelty,
        lead.severity,
        list(lead.affected_features),
        list(lead.affected_families),
        list(lead.relationship_breaks),
        list(lead.reasons),
        lead.publishable,
        state,
    )
    return str(value)
