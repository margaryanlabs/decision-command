from __future__ import annotations

import json
from datetime import datetime, timedelta
from typing import Mapping, Sequence

import asyncpg

from .adversarial_council import CouncilAssessment
from .multimodel_evidence import DisagreementAssessment, ModelEvidence, freshness_weight


def _freshness_state(*, age_seconds: float, ttl_seconds: int) -> str:
    if age_seconds <= ttl_seconds / 2.0:
        return "LIVE"
    if age_seconds <= ttl_seconds:
        return "AGING"
    if age_seconds <= ttl_seconds * 3:
        return "STALE"
    return "EXPIRED"


async def load_recent_multimodel_evidence(
    conn: asyncpg.Connection,
    *,
    instrument_id: str,
    as_of: datetime,
    max_age_seconds_by_provider: Mapping[str, int],
) -> tuple[tuple[ModelEvidence, ...], tuple[str, ...]]:
    """Load one in-TTL reading per provider with explicit freshness provenance."""
    rows: list[ModelEvidence] = []
    evidence_ids: list[str] = []
    for provider, max_age_seconds in max_age_seconds_by_provider.items():
        if max_age_seconds <= 0:
            continue
        cutoff = as_of - timedelta(seconds=max_age_seconds)
        row = await conn.fetchrow(
            """select evidence_id::text as evidence_id,provider,model_version,signal_name,
                      observed_at,generated_at,direction_score,confidence,uncertainty,horizon,
                      evidence_reference,metadata
                 from veto.multimodel_evidence
                where instrument_id=$1
                  and upper(provider)=upper($2)
                  and observed_at >= $3
                  and observed_at <= $4
                order by observed_at desc
                limit 1""",
            instrument_id,
            provider,
            cutoff,
            as_of,
        )
        if row is None:
            continue
        metadata = row["metadata"]
        if isinstance(metadata, str):
            try:
                metadata = json.loads(metadata)
            except json.JSONDecodeError:
                metadata = {}
        if not isinstance(metadata, dict):
            metadata = {}
        observed_at = row["observed_at"]
        age_seconds = max(0.0, (as_of - observed_at).total_seconds())
        rows.append(
            ModelEvidence(
                provider=str(row["provider"]),
                model_version=str(row["model_version"]),
                signal_name=str(row["signal_name"]),
                direction_score=None if row["direction_score"] is None else float(row["direction_score"]),
                confidence=float(row["confidence"]),
                uncertainty=None if row["uncertainty"] is None else float(row["uncertainty"]),
                horizon=str(row["horizon"]),
                evidence_reference=str(row["evidence_reference"]),
                metadata=metadata,
                observed_at=observed_at,
                generated_at=row["generated_at"],
                ttl_seconds=max_age_seconds,
                freshness_state=_freshness_state(
                    age_seconds=age_seconds,
                    ttl_seconds=max_age_seconds,
                ),
                freshness_weight=freshness_weight(
                    age_seconds=age_seconds,
                    ttl_seconds=max_age_seconds,
                ),
            )
        )
        evidence_ids.append(str(row["evidence_id"]))
    return tuple(rows), tuple(evidence_ids)


async def persist_multimodel_evidence(
    conn: asyncpg.Connection,
    *,
    instrument_id: str,
    observed_at: datetime,
    evidence: Sequence[ModelEvidence],
) -> dict[str, str]:
    """Persist specialized-model evidence and return provider->evidence_id lineage."""
    if not instrument_id.strip():
        raise ValueError("instrument_id is required")
    lineage: dict[str, str] = {}
    for row in evidence:
        evidence_id = await conn.fetchval(
            """insert into veto.multimodel_evidence(
                   instrument_id,observed_at,generated_at,provider,model_version,signal_name,
                   direction_score,confidence,uncertainty,horizon,evidence_reference,
                   metadata,grants_decision_authority,grants_risk_authority,
                   grants_execution_authority,methodology_version)
               values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb,false,false,false,$13)
               on conflict(instrument_id,observed_at,provider,signal_name,evidence_reference)
               do update set confidence=excluded.confidence,
                             uncertainty=excluded.uncertainty,
                             direction_score=excluded.direction_score,
                             generated_at=excluded.generated_at,
                             metadata=excluded.metadata,
                             methodology_version=excluded.methodology_version
               returning evidence_id::text""",
            instrument_id,
            observed_at,
            row.generated_at,
            row.provider,
            row.model_version,
            row.signal_name,
            row.direction_score,
            row.confidence,
            row.uncertainty,
            row.horizon,
            row.evidence_reference,
            json.dumps(dict(row.metadata), default=str),
            "multimodel-evidence-v2-freshness-aware",
        )
        lineage[row.provider] = str(evidence_id)
    return lineage


async def persist_disagreement_assessment(
    conn: asyncpg.Connection,
    *,
    instrument_id: str,
    observed_at: datetime,
    assessment: DisagreementAssessment,
    source_evidence_ids: Sequence[str],
) -> None:
    await conn.execute(
        """insert into veto.multimodel_disagreement_assessments(
               assessment_key,instrument_id,observed_at,state,disagreement_score,
               consensus_direction,active_providers,missing_providers,reason_codes,
               source_evidence_ids,grants_decision_authority,grants_risk_authority,
               grants_execution_authority,methodology_version)
           values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::uuid[],false,false,false,$11)
           on conflict(assessment_key) do nothing""",
        assessment.assessment_key,
        instrument_id,
        observed_at,
        assessment.state.value,
        assessment.disagreement_score,
        assessment.consensus_direction,
        list(assessment.active_providers),
        list(assessment.missing_providers),
        list(assessment.reason_codes),
        list(source_evidence_ids),
        assessment.methodology_version,
    )


async def persist_council_assessment(
    conn: asyncpg.Connection,
    *,
    instrument_id: str,
    observed_at: datetime,
    assessment: CouncilAssessment,
) -> None:
    await conn.execute(
        """insert into veto.adversarial_council_assessments(
               assessment_key,instrument_id,observed_at,state,consensus_direction,
               directional_spread,blocking_roles,role_scores,reason_codes,
               grants_decision_authority,grants_risk_authority,grants_execution_authority,
               methodology_version)
           values($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,false,false,false,$10)
           on conflict(assessment_key) do nothing""",
        assessment.assessment_key,
        instrument_id,
        observed_at,
        assessment.state.value,
        assessment.consensus_direction,
        assessment.directional_spread,
        list(assessment.blocking_roles),
        json.dumps(dict(assessment.role_scores)),
        list(assessment.reason_codes),
        assessment.methodology_version,
    )
