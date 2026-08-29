from __future__ import annotations

import os
from datetime import datetime, timezone
from typing import Any

import asyncpg


class VetoEvidenceUnavailable(RuntimeError):
    """Raised when VETO cannot support a claim from observed, sufficiently fresh evidence."""


def _dsn() -> str:
    value = os.environ.get("VETO_DB_URL", "").strip()
    if not value:
        raise VetoEvidenceUnavailable("VETO_DB_URL is not configured; live VETO evidence is unavailable.")
    return value


def _iso(value: Any) -> str | None:
    return value.isoformat() if hasattr(value, "isoformat") else (str(value) if value is not None else None)


def _age_seconds(value: Any) -> float | None:
    if value is None:
        return None
    now = datetime.now(timezone.utc)
    if getattr(value, "tzinfo", None) is None:
        value = value.replace(tzinfo=timezone.utc)
    return max(0.0, (now - value).total_seconds())


async def get_market_state(symbol: str, *, max_age_seconds: int = 30) -> dict[str, Any]:
    """Return latest observed VETO market evidence, or fail closed when absent/stale."""
    symbol = symbol.strip().upper()
    if not symbol or len(symbol) > 32:
        raise ValueError("symbol must be a non-empty market symbol up to 32 characters")

    conn = await asyncpg.connect(_dsn(), command_timeout=10)
    try:
        safety = await conn.fetchrow(
            """select symbol,event_ts,safety_score,verdict,integrity_risk,liquidity_risk,
                      crowding_risk,liquidation_risk,volatility_risk,flow_risk,venue_risk,
                      reasons,reevaluate_when,model_version
               from public.veto_market_safety_latest where upper(symbol)=upper($1)""",
            symbol,
        )
        regime = await conn.fetchrow(
            """select observed_at,primary_regime,probabilities,confidence,data_quality_score,
                      model_version,calculation_version
               from veto.regime_snapshots
               where upper(instrument_id)=upper($1) or upper(instrument_id)=upper($2)
               order by observed_at desc limit 1""",
            symbol,
            f"{symbol}-USD",
        )
        providers = await conn.fetch(
            """select provider_id,display_name,integration_state,health_status,last_observed_at
               from veto.providers
               where $1=any(asset_classes) or 'crypto'=any(asset_classes)
               order by provider_id""",
            "crypto",
        )
        incidents = await conn.fetch(
            """select provider_id,incident_type,severity,detected_at,detail
               from veto.data_quality_incidents
               where resolved_at is null and (instrument_id is null or upper(instrument_id)=upper($1))
               order by detected_at desc limit 8""",
            symbol,
        )
    finally:
        await conn.close()

    if safety is None:
        raise VetoEvidenceUnavailable(f"No observed VETO market-safety state exists for {symbol}.")

    age = _age_seconds(safety["event_ts"])
    if age is None or age > max_age_seconds:
        age_text = "unknown" if age is None else f"{age:.1f}s"
        raise VetoEvidenceUnavailable(
            f"Latest {symbol} evidence is stale ({age_text}) and exceeds the {max_age_seconds}s freshness boundary."
        )

    return {
        "status": "OBSERVED",
        "symbol": safety["symbol"],
        "observed_at": _iso(safety["event_ts"]),
        "age_seconds": round(age, 2),
        "safety": {
            "score": float(safety["safety_score"]),
            "verdict": safety["verdict"],
            "risks": {
                "integrity": float(safety["integrity_risk"]),
                "liquidity": float(safety["liquidity_risk"]),
                "crowding": float(safety["crowding_risk"]),
                "liquidation": float(safety["liquidation_risk"]),
                "volatility": float(safety["volatility_risk"]),
                "flow": float(safety["flow_risk"]),
                "venue": float(safety["venue_risk"]),
            },
            "reasons": safety["reasons"],
            "reevaluate_when": safety["reevaluate_when"],
            "model_version": safety["model_version"],
        },
        "regime": None if regime is None else {
            "observed_at": _iso(regime["observed_at"]),
            "primary": regime["primary_regime"],
            "probabilities": regime["probabilities"],
            "confidence": float(regime["confidence"]),
            "data_quality_score": float(regime["data_quality_score"]),
            "model_version": regime["model_version"],
            "calculation_version": regime["calculation_version"],
        },
        "providers": [
            {
                "provider_id": row["provider_id"],
                "name": row["display_name"],
                "integration_state": row["integration_state"],
                "health_status": row["health_status"],
                "last_observed_at": _iso(row["last_observed_at"]),
            }
            for row in providers
        ],
        "open_quality_incidents": [
            {
                "provider_id": row["provider_id"],
                "type": row["incident_type"],
                "severity": row["severity"],
                "detected_at": _iso(row["detected_at"]),
                "detail": row["detail"],
            }
            for row in incidents
        ],
        "boundary": "Observed VETO evidence only. This is decision-support information, not autonomous trade execution.",
    }


async def explain_decision(decision_id: str) -> dict[str, Any]:
    """Read one persisted immutable VETO decision and its evidence graph."""
    decision_id = decision_id.strip()
    if not decision_id or len(decision_id) > 80:
        raise ValueError("decision_id is required")

    conn = await asyncpg.connect(_dsn(), command_timeout=10)
    try:
        row = await conn.fetchrow(
            """select decision_id::text,instrument_id,direction,entry,stop,target,position_size,
                      horizon,decision,confidence,confidence_components,expected_value,
                      regime_probabilities,data_quality,event_risk,execution_analysis,
                      portfolio_effect,evidence,counter_evidence,risks,schema_version,
                      model_version,calculation_version,created_at,expires_at
               from veto.decision_records where decision_id::text=$1""",
            decision_id,
        )
        if row is None:
            raise VetoEvidenceUnavailable(f"VETO decision {decision_id} was not found.")
        factors = await conn.fetch(
            """select ordinal,factor,contribution,evidence,feature_version,feature_quality
               from veto.decision_factors where decision_id::text=$1 order by ordinal""",
            decision_id,
        )
        conditions = await conn.fetch(
            """select condition_id::text,metric,operator,threshold,current_value,description,source,calculation_version
               from veto.reevaluation_conditions where decision_id::text=$1 order by condition_id""",
            decision_id,
        )
    finally:
        await conn.close()

    return {
        "decision_id": row["decision_id"],
        "instrument_id": row["instrument_id"],
        "proposal": {
            "direction": row["direction"],
            "entry": float(row["entry"]),
            "stop": float(row["stop"]),
            "target": float(row["target"]),
            "position_size": float(row["position_size"]),
            "horizon": row["horizon"],
        },
        "decision": row["decision"],
        "confidence": float(row["confidence"]),
        "confidence_components": row["confidence_components"],
        "expected_value": row["expected_value"],
        "regime_probabilities": row["regime_probabilities"],
        "data_quality": row["data_quality"],
        "event_risk": row["event_risk"],
        "execution_analysis": row["execution_analysis"],
        "portfolio_effect": row["portfolio_effect"],
        "evidence": row["evidence"],
        "counter_evidence": row["counter_evidence"],
        "risks": row["risks"],
        "factors": [dict(item) for item in factors],
        "reconsideration_conditions": [dict(item) for item in conditions],
        "created_at": _iso(row["created_at"]),
        "expires_at": _iso(row["expires_at"]),
        "schema_version": row["schema_version"],
        "model_version": row["model_version"],
        "calculation_version": row["calculation_version"],
        "boundary": "Explanation of an existing persisted decision only; no trade is placed or modified.",
    }
