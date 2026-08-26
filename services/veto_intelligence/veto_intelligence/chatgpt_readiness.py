from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any, Mapping

import asyncpg

from .chatgpt_service import VetoEvidenceUnavailable, _age_seconds, _dsn, _iso


CANONICAL_REQUIRED_FAMILIES = (
    "canonical_evidence",
    "market_admission",
    "regime",
    "data_quality",
    "time_integrity",
)

CANONICAL_PRIVATE_FAMILIES = (
    "portfolio",
    "execution",
)


@dataclass(slots=True, frozen=True)
class ReadinessAssessment:
    ready_for_market_level: bool
    ready_for_canonical_public: bool
    ready_for_private_pretrade: bool
    missing_public: tuple[str, ...]
    missing_private: tuple[str, ...]

    def to_dict(self) -> dict[str, Any]:
        return {
            "ready_for_market_level": self.ready_for_market_level,
            "ready_for_canonical_public": self.ready_for_canonical_public,
            "ready_for_private_pretrade": self.ready_for_private_pretrade,
            "missing_public": list(self.missing_public),
            "missing_private": list(self.missing_private),
        }


def assess_capabilities(families: Mapping[str, bool]) -> ReadinessAssessment:
    missing_public = tuple(name for name in CANONICAL_REQUIRED_FAMILIES if not families.get(name, False))
    missing_private = tuple(name for name in CANONICAL_PRIVATE_FAMILIES if not families.get(name, False))
    return ReadinessAssessment(
        ready_for_market_level=bool(families.get("market_admission", False)),
        ready_for_canonical_public=not missing_public,
        ready_for_private_pretrade=(not missing_public and not missing_private),
        missing_public=missing_public,
        missing_private=missing_private,
    )


async def get_analysis_readiness(symbol: str, direction: str | None = None, *, max_age_seconds: int = 30) -> dict[str, Any]:
    """Report what VETO can truthfully evaluate for a market right now.

    This endpoint intentionally separates public market evidence from private
    portfolio/execution state. It is a routing/readiness surface, not a signal.
    """
    symbol = symbol.strip().upper()
    if not symbol or len(symbol) > 32:
        raise ValueError("symbol must be a non-empty market symbol up to 32 characters")
    normalized_direction = direction.strip().lower() if direction else None
    if normalized_direction not in {None, "long", "short"}:
        raise ValueError("direction must be LONG or SHORT when supplied")

    conn = await asyncpg.connect(_dsn(), command_timeout=10)
    canonical = None
    try:
        if normalized_direction:
            admission = await conn.fetchrow(
                """select event_ts,expires_at,evidence_coverage,model_version
                   from public.veto_trade_admission_latest
                   where upper(symbol)=upper($1) and direction=$2""",
                symbol,
                normalized_direction,
            )
        else:
            admission = await conn.fetchrow(
                """select event_ts,expires_at,evidence_coverage,model_version
                   from public.veto_trade_admission_latest
                   where upper(symbol)=upper($1)
                   order by event_ts desc limit 1""",
                symbol,
            )

        regime = await conn.fetchrow(
            """select observed_at,data_quality_score,model_version,calculation_version
               from veto.regime_snapshots
               where upper(instrument_id)=upper($1) or upper(instrument_id)=upper($2)
               order by observed_at desc limit 1""",
            symbol,
            f"{symbol}-USD",
        )
        safety = await conn.fetchrow(
            """select event_ts,safety_score,integrity_risk,model_version
               from public.veto_market_safety_latest where upper(symbol)=upper($1)""",
            symbol,
        )
        try:
            canonical = await conn.fetchrow(
                """select snapshot_id::text,observed_at,expires_at,instrument_id,
                          regime_primary,regime_confidence,model_version,calculation_version
                   from veto.pretrade_evidence_snapshots
                   where upper(symbol)=upper($1) and public_scope=true
                   order by observed_at desc limit 1""",
                symbol,
            )
        except (asyncpg.UndefinedTableError, asyncpg.InvalidSchemaNameError):
            canonical = None
    finally:
        await conn.close()

    admission_age = None if admission is None else _age_seconds(admission["event_ts"])
    regime_age = None if regime is None else _age_seconds(regime["observed_at"])
    safety_age = None if safety is None else _age_seconds(safety["event_ts"])
    canonical_age = None if canonical is None else _age_seconds(canonical["observed_at"])

    now = datetime.now(timezone.utc)
    admission_not_expired = False
    if admission is not None and admission["expires_at"] is not None:
        expires_at = admission["expires_at"]
        if getattr(expires_at, "tzinfo", None) is None:
            expires_at = expires_at.replace(tzinfo=timezone.utc)
        admission_not_expired = expires_at > now

    canonical_not_expired = False
    if canonical is not None and canonical["expires_at"] is not None:
        expires_at = canonical["expires_at"]
        if getattr(expires_at, "tzinfo", None) is None:
            expires_at = expires_at.replace(tzinfo=timezone.utc)
        canonical_not_expired = expires_at > now

    families = {
        "canonical_evidence": bool(canonical and canonical_age is not None and canonical_age <= max_age_seconds and canonical_not_expired),
        "market_admission": bool(admission and admission_age is not None and admission_age <= max_age_seconds and admission_not_expired),
        "regime": bool(regime and regime_age is not None and regime_age <= max_age_seconds),
        "data_quality": bool(regime and float(regime["data_quality_score"]) >= 72.0),
        "time_integrity": bool(safety and safety_age is not None and safety_age <= max_age_seconds),
        # These are deliberately false in the public ChatGPT surface until OAuth/owner-scoped state is wired.
        "portfolio": False,
        "execution": False,
    }
    assessment = assess_capabilities(families)

    return {
        "status": "READY" if assessment.ready_for_market_level else "DECISION_UNAVAILABLE",
        "symbol": symbol,
        "direction": None if normalized_direction is None else normalized_direction.upper(),
        "assessment": assessment.to_dict(),
        "families": families,
        "evidence": {
            "canonical_pretrade": None if canonical is None else {
                "snapshot_id": canonical["snapshot_id"],
                "instrument_id": canonical["instrument_id"],
                "observed_at": _iso(canonical["observed_at"]),
                "age_seconds": None if canonical_age is None else round(canonical_age, 2),
                "expires_at": _iso(canonical["expires_at"]),
                "regime_primary": canonical["regime_primary"],
                "regime_confidence": float(canonical["regime_confidence"]),
                "model_version": canonical["model_version"],
                "calculation_version": canonical["calculation_version"],
            },
            "market_admission": None if admission is None else {
                "observed_at": _iso(admission["event_ts"]),
                "age_seconds": None if admission_age is None else round(admission_age, 2),
                "expires_at": _iso(admission["expires_at"]),
                "evidence_coverage": float(admission["evidence_coverage"]),
                "model_version": admission["model_version"],
            },
            "regime": None if regime is None else {
                "observed_at": _iso(regime["observed_at"]),
                "age_seconds": None if regime_age is None else round(regime_age, 2),
                "data_quality_score": float(regime["data_quality_score"]),
                "model_version": regime["model_version"],
                "calculation_version": regime["calculation_version"],
            },
            "market_safety": None if safety is None else {
                "observed_at": _iso(safety["event_ts"]),
                "age_seconds": None if safety_age is None else round(safety_age, 2),
                "safety_score": float(safety["safety_score"]),
                "integrity_risk": float(safety["integrity_risk"]),
                "model_version": safety["model_version"],
            },
        },
        "private_state": {
            "portfolio": "AUTH_REQUIRED_NOT_CONNECTED",
            "execution": "AUTH_REQUIRED_NOT_CONNECTED",
        },
        "boundary": (
            "Readiness only. canonical_evidence=true means VETO can reconstruct a fresh deterministic public pretrade decision. "
            "Private portfolio/execution readiness remains false until authenticated owner-scoped state is connected."
        ),
    }
