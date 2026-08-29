from __future__ import annotations

from dataclasses import replace
from typing import Mapping

from .admission import AdmissionContext
from .feature_store import FeatureSnapshot
from .pretrade_engine import PreTradeEvidence


PUBLIC_PRETRADE_SNAPSHOT_VERSION = "public-pretrade-snapshot-v1"

# Only observed runtime features with stable semantics belong in the public
# ChatGPT pretrade evidence plane. Private account/portfolio fields are excluded
# by construction in pretrade_evidence_repository._public_admission_payload.
DEFAULT_PUBLIC_FEATURES = (
    "spread_bps",
    "depth_imbalance",
    "order_flow_imbalance",
    "microprice_edge_bps",
    "quote_churn_z",
    "liquidity_vacuum_z",
    "liquidation_pressure_z",
    "liquidation_skew",
    "oi_change_pct",
    "oi_shock_z",
    "funding_z",
    "crowding_score",
    "venue_dislocation_bps",
    "volatility_shock_z",
    "market_integrity_score",
    "data_quality_score",
    "time_integrity_score",
    "feed_integrity_score",
    "venue_health_score",
    "macro_impulse_z",
    "dollar_impulse_z",
    "real_yield_impulse_z",
    "financial_conditions_z",
    "institutional_positioning_z",
    "flow_impulse_z",
    "scheduled_event_risk",
    "geopolitical_event_risk",
    "event_confidence",
    "external_context_coverage",
    "spot_perp_divergence_bps",
    "funding_dispersion_bps",
)


def _num(values: Mapping[str, object], name: str, default: float = 0.0) -> float:
    value = values.get(name)
    return float(value) if isinstance(value, (int, float)) else default


def _optional_num(values: Mapping[str, object], name: str) -> float | None:
    value = values.get(name)
    return float(value) if isinstance(value, (int, float)) else None


def admission_context_from_feature_snapshot(snapshot: FeatureSnapshot) -> AdmissionContext:
    """Reconstruct the market-only admission input from persisted versioned features.

    Unknown optional families remain None. Required microstructure fields use
    neutral zero only where the runtime feature map itself omitted the field;
    data-quality and timing gates remain fail-closed through their explicit scores.
    """
    values = snapshot.flat()
    spread_bps = max(0.0, _num(values, "spread_bps"))
    evidence_age_seconds = max(0.0, _num(values, "evidence_age_seconds"))
    data_quality_score = max(0.0, min(100.0, _num(values, "data_quality_score", snapshot.quality)))
    time_integrity_score = max(0.0, min(100.0, _num(values, "time_integrity_score")))
    venue_health_score = max(0.0, min(100.0, _num(values, "venue_health_score")))
    quality_label = str(values.get("data_quality_status") or "INVALID").upper()
    if quality_label not in {"GOOD", "DEGRADED", "INVALID"}:
        quality_label = "INVALID"

    structural_edge = _num(values, "microprice_edge_bps")
    return AdmissionContext(
        data_quality=quality_label,  # type: ignore[arg-type]
        data_quality_score=data_quality_score,
        venue_health_score=venue_health_score,
        time_integrity_score=time_integrity_score,
        spread_bps=spread_bps,
        expected_slippage_bps=max(0.35, spread_bps * 0.35),
        venue_dislocation_bps=_num(values, "venue_dislocation_bps"),
        liquidity_vacuum_z=_num(values, "liquidity_vacuum_z"),
        volatility_shock_z=_num(values, "volatility_shock_z"),
        order_flow_imbalance=_num(values, "order_flow_imbalance"),
        microprice_edge_bps=structural_edge,
        depth_imbalance=_num(values, "depth_imbalance"),
        liquidation_skew=_num(values, "liquidation_skew"),
        funding_z=_num(values, "funding_z"),
        oi_shock_z=_num(values, "oi_shock_z"),
        basis_z=_num(values, "basis_z"),
        macro_impulse_z=_optional_num(values, "macro_impulse_z"),
        dollar_impulse_z=_optional_num(values, "dollar_impulse_z"),
        real_yield_impulse_z=_optional_num(values, "real_yield_impulse_z"),
        financial_conditions_z=_optional_num(values, "financial_conditions_z"),
        institutional_positioning_z=_optional_num(values, "institutional_positioning_z"),
        flow_impulse_z=_optional_num(values, "flow_impulse_z"),
        scheduled_event_risk=_optional_num(values, "scheduled_event_risk"),
        geopolitical_event_risk=_optional_num(values, "geopolitical_event_risk"),
        event_confidence=_optional_num(values, "event_confidence"),
        portfolio_observed=False,
        forecast_edge_bps=structural_edge,
        # The public snapshot has no user-specific model calibration. Zero is an
        # explicit conservative confidence boundary, not a synthesized estimate.
        model_confidence=0.0,
        calibration_error=1.0,
        evidence_age_seconds=evidence_age_seconds,
    )


def _agreement_percent(actions: list[str]) -> float:
    """Return observed model/action agreement, not a probability of profit."""
    clean = [value for value in actions if value]
    if not clean:
        return 0.0
    counts: dict[str, int] = {}
    for value in clean:
        counts[value] = counts.get(value, 0) + 1
    return round(100.0 * max(counts.values()) / len(clean), 1)


def build_public_pretrade_evidence(
    *,
    admission_context: AdmissionContext,
    features: Mapping[str, object],
    source_venues: list[str] | tuple[str, ...],
    tactical_actions: list[str] | tuple[str, ...],
    feature_version: str = "legacy-runtime-v80",
    required_sample: int = 1,
) -> tuple[AdmissionContext, PreTradeEvidence]:
    """Build the durable market-only evidence used by ChatGPT canonical pretrade.

    The function never upgrades missing values into observations. It copies only
    fields that are actually present in the runtime feature map. It also strips
    all private portfolio state from the admission context before persistence.
    """
    public_context = replace(
        admission_context,
        portfolio_observed=False,
        portfolio_risk_pct=0.0,
        portfolio_drawdown_pct=0.0,
        concentration_pct=0.0,
        correlated_exposure_pct=0.0,
        duplicate_exposure=False,
    )

    selected = {
        name: value
        for name in DEFAULT_PUBLIC_FEATURES
        if name in features and isinstance(value := features.get(name), (int, float, str, bool))
    }
    selected["evidence_age_seconds"] = public_context.evidence_age_seconds
    selected["data_quality_score"] = public_context.data_quality_score
    selected["venue_health_score"] = public_context.venue_health_score

    quality_score = max(0.0, min(100.0, float(public_context.data_quality_score)))
    versions = {name: feature_version for name in selected}
    qualities = {name: quality_score for name in selected}
    lineage_refs = tuple(f"venue:{venue}" for venue in source_venues)
    lineage = {name: lineage_refs for name in selected}

    evidence = PreTradeEvidence(
        features=selected,
        feature_versions=versions,
        feature_quality=qualities,
        lineage=lineage,
        # This runtime snapshot is one contemporaneous observation. Historical
        # sample support belongs to calibrated research/outcome systems and must
        # not be fabricated here.
        sample_size=1,
        required_sample=max(1, required_sample),
        model_agreement=_agreement_percent(list(tactical_actions)),
    )
    return public_context, evidence
