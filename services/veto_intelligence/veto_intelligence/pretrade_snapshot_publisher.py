from __future__ import annotations

from typing import Mapping

import asyncpg

from .admission import AdmissionContext
from .pretrade_evidence_repository import persist_pretrade_evidence_snapshot
from .pretrade_snapshot_builder import build_public_pretrade_evidence
from .regime import RegimeSnapshot


PRETRADE_SNAPSHOT_PUBLISHER_VERSION = "pretrade-snapshot-publisher-v1"


async def publish_runtime_pretrade_snapshot(
    connection: asyncpg.Connection,
    *,
    symbol: str,
    instrument_id: str,
    admission_context: AdmissionContext,
    features: Mapping[str, object],
    regime: RegimeSnapshot,
    source_venues: list[str] | tuple[str, ...],
    tactical_actions: list[str] | tuple[str, ...],
    source_feature_snapshot: str,
    model_version: str,
    ttl_seconds: int = 30,
) -> str:
    """Publish one fresh market-only evidence bundle for canonical ChatGPT pretrade.

    This function is intentionally side-effect limited to the durable evidence
    snapshot. It does not create a user decision and it does not execute trades.
    """
    public_context, evidence = build_public_pretrade_evidence(
        admission_context=admission_context,
        features=features,
        source_venues=source_venues,
        tactical_actions=tactical_actions,
    )
    return await persist_pretrade_evidence_snapshot(
        connection,
        symbol=symbol,
        instrument_id=instrument_id,
        admission_context=public_context,
        evidence=evidence,
        regime=regime,
        source_feature_snapshot=source_feature_snapshot,
        model_version=model_version,
        calculation_version=PRETRADE_SNAPSHOT_PUBLISHER_VERSION,
        observed_at=regime.observed_at,
        ttl_seconds=ttl_seconds,
    )
