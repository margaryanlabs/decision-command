from __future__ import annotations

import json
from dataclasses import asdict
from datetime import datetime, timedelta, timezone
from typing import Mapping

import asyncpg

from .admission import AdmissionContext
from .pretrade_engine import PreTradeEvidence
from .regime import RegimeSnapshot


PRETRADE_EVIDENCE_REPOSITORY_VERSION = "pretrade-evidence-repository-v1"


def _json(value: object) -> str:
    return json.dumps(value, separators=(",", ":"), default=str)


def _public_admission_payload(ctx: AdmissionContext) -> dict[str, object]:
    payload = asdict(ctx)
    # Private portfolio state is never persisted in the public ChatGPT evidence
    # plane. Keep only the explicit observation bit and zero the private values.
    payload["portfolio_observed"] = False
    payload["portfolio_risk_pct"] = 0.0
    payload["portfolio_drawdown_pct"] = 0.0
    payload["concentration_pct"] = 0.0
    payload["correlated_exposure_pct"] = 0.0
    payload["duplicate_exposure"] = False
    return payload


async def persist_pretrade_evidence_snapshot(
    connection: asyncpg.Connection,
    *,
    symbol: str,
    instrument_id: str,
    admission_context: AdmissionContext,
    evidence: PreTradeEvidence,
    regime: RegimeSnapshot,
    source_feature_snapshot: str,
    model_version: str,
    calculation_version: str,
    observed_at: datetime | None = None,
    ttl_seconds: int = 30,
) -> str:
    """Persist market-level evidence required for canonical ChatGPT pretrade.

    This function is deliberately incapable of persisting private portfolio or
    account credentials. Authenticated private state is applied later, inside the
    owner-scoped pretrade request path.
    """
    observed_at = observed_at or regime.observed_at or datetime.now(timezone.utc)
    if observed_at.tzinfo is None:
        observed_at = observed_at.replace(tzinfo=timezone.utc)
    expires_at = observed_at + timedelta(seconds=max(5, min(ttl_seconds, 300)))

    row = await connection.fetchrow(
        """insert into veto.pretrade_evidence_snapshots(
          symbol,instrument_id,observed_at,expires_at,admission_context,feature_values,
          feature_versions,feature_quality,lineage,regime_primary,regime_probabilities,
          regime_evidence,regime_confidence,sample_size,required_sample,model_agreement,
          source_feature_snapshot,model_version,calculation_version,public_scope
        ) values(
          $1,$2,$3,$4,$5::jsonb,$6::jsonb,$7::jsonb,$8::jsonb,$9::jsonb,$10,
          $11::jsonb,$12::jsonb,$13,$14,$15,$16,$17,$18,$19,true
        )
        on conflict(symbol,observed_at,model_version) do update set
          expires_at=excluded.expires_at,
          admission_context=excluded.admission_context,
          feature_values=excluded.feature_values,
          feature_versions=excluded.feature_versions,
          feature_quality=excluded.feature_quality,
          lineage=excluded.lineage,
          regime_primary=excluded.regime_primary,
          regime_probabilities=excluded.regime_probabilities,
          regime_evidence=excluded.regime_evidence,
          regime_confidence=excluded.regime_confidence,
          sample_size=excluded.sample_size,
          required_sample=excluded.required_sample,
          model_agreement=excluded.model_agreement,
          source_feature_snapshot=excluded.source_feature_snapshot,
          calculation_version=excluded.calculation_version
        returning snapshot_id::text""",
        symbol.upper(),
        instrument_id,
        observed_at,
        expires_at,
        _json(_public_admission_payload(admission_context)),
        _json(dict(evidence.features)),
        _json(dict(evidence.feature_versions)),
        _json(dict(evidence.feature_quality)),
        _json({key: list(value) for key, value in evidence.lineage.items()}),
        regime.primary,
        _json(regime.probabilities),
        _json(regime.evidence),
        regime.confidence,
        evidence.sample_size,
        evidence.required_sample,
        evidence.model_agreement,
        source_feature_snapshot,
        model_version,
        calculation_version,
    )
    return str(row["snapshot_id"])


async def load_latest_pretrade_evidence_snapshot(
    connection: asyncpg.Connection,
    *,
    symbol: str,
    max_age_seconds: int = 30,
) -> Mapping[str, object] | None:
    return await connection.fetchrow(
        """select * from veto.pretrade_evidence_snapshots
        where upper(symbol)=upper($1)
          and public_scope=true
          and observed_at >= now() - ($2::text || ' seconds')::interval
          and expires_at > now()
        order by observed_at desc limit 1""",
        symbol,
        max(5, min(max_age_seconds, 300)),
    )
