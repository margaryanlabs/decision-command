from __future__ import annotations

from typing import Any, Mapping

import asyncpg

from .admission import AdmissionContext
from .chatgpt_service import VetoEvidenceUnavailable, _dsn, _iso
from .pretrade_evidence_repository import load_latest_pretrade_evidence_snapshot


EVENT_INTELLIGENCE_VERSION = "chatgpt-event-intelligence-v1"


def _mapping(value: object, name: str) -> Mapping[str, Any]:
    if isinstance(value, Mapping):
        return value
    raise VetoEvidenceUnavailable(f"Canonical pretrade snapshot has invalid {name} payload.")


def _ctx(row: Mapping[str, object]) -> AdmissionContext:
    payload = dict(_mapping(row["admission_context"], "admission_context"))
    payload["portfolio_observed"] = False
    payload["portfolio_risk_pct"] = 0.0
    payload["portfolio_drawdown_pct"] = 0.0
    payload["concentration_pct"] = 0.0
    payload["correlated_exposure_pct"] = 0.0
    payload["duplicate_exposure"] = False
    return AdmissionContext(**payload)


def classify_event_posture(
    scheduled_event_risk: float | None,
    geopolitical_event_risk: float | None,
    event_confidence: float | None,
) -> dict[str, Any]:
    scheduled = None if scheduled_event_risk is None else max(0.0, min(float(scheduled_event_risk), 1.0))
    geopolitical = None if geopolitical_event_risk is None else max(0.0, min(float(geopolitical_event_risk), 1.0))
    confidence = None if event_confidence is None else max(0.0, min(float(event_confidence), 1.0))
    observed = [value for value in (scheduled, geopolitical) if value is not None]
    if not observed:
        return {
            "posture": "UNOBSERVED",
            "event_risk": None,
            "confidence": confidence,
            "reason": "No observed scheduled or geopolitical event-risk inputs are present in the fresh VETO snapshot.",
        }
    peak = max(observed)
    effective = peak * max(0.5, confidence or 0.0)
    if effective >= 0.78:
        posture = "VETO_WINDOW"
    elif effective >= 0.55:
        posture = "WAIT_WINDOW"
    elif effective >= 0.30:
        posture = "ELEVATED_CAUTION"
    else:
        posture = "NORMAL_EVENT_RISK"
    return {
        "posture": posture,
        "event_risk": round(peak, 4),
        "effective_event_risk": round(effective, 4),
        "scheduled_event_risk": scheduled,
        "geopolitical_event_risk": geopolitical,
        "confidence": confidence,
    }


async def get_event_risk_state(symbol: str, max_age_seconds: int = 30) -> dict[str, Any]:
    symbol = symbol.strip().upper()
    if not symbol or len(symbol) > 32:
        raise ValueError("symbol is required")

    conn = await asyncpg.connect(_dsn(), command_timeout=10)
    try:
        row = await load_latest_pretrade_evidence_snapshot(
            conn,
            symbol=symbol,
            max_age_seconds=max(5, min(max_age_seconds, 300)),
        )
    finally:
        await conn.close()
    if row is None:
        raise VetoEvidenceUnavailable(f"No fresh canonical VETO evidence snapshot exists for {symbol}.")

    ctx = _ctx(row)
    posture = classify_event_posture(
        ctx.scheduled_event_risk,
        ctx.geopolitical_event_risk,
        ctx.event_confidence,
    )
    return {
        "status": "OBSERVED_EVENT_RISK",
        "symbol": symbol,
        "observed_at": _iso(row["observed_at"]),
        "snapshot_id": str(row["snapshot_id"]),
        "regime": row["regime_primary"],
        "event": posture,
        "version": EVENT_INTELLIGENCE_VERSION,
        "boundary": (
            "This reports event-risk inputs already observed by VETO. It does not infer an unseen calendar event, headline, or geopolitical development, and it does not predict the event outcome."
        ),
    }
