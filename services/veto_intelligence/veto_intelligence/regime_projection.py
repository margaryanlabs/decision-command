from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone

from .feature_store import FeatureSnapshot
from .regime import RegimeSnapshot

REGIME_PROJECTION_VERSION = "regime-projection-v1"


@dataclass(frozen=True, slots=True)
class RegimeProjection:
    instrument_id: str
    observed_at: datetime
    primary_regime: str
    confidence: float
    data_quality_score: float
    probabilities: dict[str, float]
    evidence: dict[str, float]
    source_feature_snapshot: str
    feature_schema_version: str
    regime_model_version: str
    projection_version: str = REGIME_PROJECTION_VERSION


def _utc(value: datetime) -> datetime:
    return value.astimezone(timezone.utc) if value.tzinfo is not None else value.replace(tzinfo=timezone.utc)


def build_regime_projection(
    features: FeatureSnapshot,
    regime: RegimeSnapshot,
    source_feature_snapshot: str,
) -> RegimeProjection:
    """Build the bounded Postgres projection from the already-classified regime.

    This function never reclassifies the market. The exact `regime-prob-v1`
    snapshot sent to analytical history is projected into Postgres so operational
    consumers do not depend on ClickHouse for the current regime.
    """
    instrument_id = features.instrument_id.strip()
    source = source_feature_snapshot.strip()
    if not instrument_id:
        raise ValueError("instrument_id is required")
    if not source:
        raise ValueError("source_feature_snapshot is required")
    if not features.schema_version.strip():
        raise ValueError("feature schema version is required")
    if not regime.model_version.strip():
        raise ValueError("regime model version is required")

    feature_ts = _utc(features.observed_at)
    regime_ts = _utc(regime.observed_at)
    if feature_ts != regime_ts:
        raise ValueError("regime and feature snapshot timestamps must match")

    confidence = float(regime.confidence)
    quality = float(features.quality)
    if not 0.0 <= confidence <= 100.0:
        raise ValueError("regime confidence must be within 0..100")
    if not 0.0 <= quality <= 100.0:
        raise ValueError("feature data quality must be within 0..100")
    if not regime.probabilities:
        raise ValueError("regime probabilities are required")
    if regime.primary not in regime.probabilities:
        raise ValueError("primary regime must exist in probabilities")

    probabilities: dict[str, float] = {}
    for name, raw in regime.probabilities.items():
        key = str(name).strip()
        value = float(raw)
        if not key:
            raise ValueError("regime probability name is required")
        if not 0.0 <= value <= 100.0:
            raise ValueError(f"regime probability outside 0..100: {key}")
        probabilities[key] = value

    evidence: dict[str, float] = {}
    for name, raw in regime.evidence.items():
        key = str(name).strip()
        if not key:
            raise ValueError("regime evidence name is required")
        evidence[key] = float(raw)

    return RegimeProjection(
        instrument_id=instrument_id,
        observed_at=regime_ts,
        primary_regime=regime.primary,
        confidence=confidence,
        data_quality_score=quality,
        probabilities=probabilities,
        evidence=evidence,
        source_feature_snapshot=source,
        feature_schema_version=features.schema_version,
        regime_model_version=regime.model_version,
    )
