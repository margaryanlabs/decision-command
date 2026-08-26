from __future__ import annotations

from typing import Any, Mapping

import asyncpg

from .admission import AdmissionContext
from .chatgpt_bridge import build_chatgpt_decision_brief
from .chatgpt_service import VetoEvidenceUnavailable
from .decision_object import Direction, TradeProposal
from .decision_repository import persist_structured_decision
from .pretrade_engine import PRETRADE_ENGINE_VERSION, PreTradeEvidence, analyze_pretrade
from .pretrade_evidence_repository import load_latest_pretrade_evidence_snapshot
from .regime import RegimeSnapshot


CANONICAL_CHATGPT_VERSION = "chatgpt-canonical-pretrade-v1"


def _mapping(value: object, name: str) -> Mapping[str, Any]:
    if isinstance(value, Mapping):
        return value
    raise VetoEvidenceUnavailable(f"Canonical pretrade snapshot has invalid {name} payload.")


def _admission_context(row: Mapping[str, object]) -> AdmissionContext:
    payload = dict(_mapping(row["admission_context"], "admission_context"))
    # Public snapshots are deliberately portfolio-blind. This prevents a market
    # result from being mislabeled as personalized account advice.
    payload["portfolio_observed"] = False
    payload["portfolio_risk_pct"] = 0.0
    payload["portfolio_drawdown_pct"] = 0.0
    payload["concentration_pct"] = 0.0
    payload["correlated_exposure_pct"] = 0.0
    payload["duplicate_exposure"] = False
    return AdmissionContext(**payload)


def _evidence(row: Mapping[str, object]) -> PreTradeEvidence:
    raw_lineage = _mapping(row["lineage"], "lineage")
    return PreTradeEvidence(
        features=dict(_mapping(row["feature_values"], "feature_values")),
        feature_versions={str(k): str(v) for k, v in _mapping(row["feature_versions"], "feature_versions").items()},
        feature_quality={str(k): float(v) for k, v in _mapping(row["feature_quality"], "feature_quality").items()},
        lineage={str(k): tuple(str(item) for item in value) for k, value in raw_lineage.items()},
        sample_size=int(row["sample_size"]),
        required_sample=int(row["required_sample"]),
        model_agreement=float(row["model_agreement"]),
    )


def _regime(row: Mapping[str, object]) -> RegimeSnapshot:
    return RegimeSnapshot(
        primary=str(row["regime_primary"]),
        probabilities={str(k): float(v) for k, v in _mapping(row["regime_probabilities"], "regime_probabilities").items()},
        evidence={str(k): float(v) for k, v in _mapping(row["regime_evidence"], "regime_evidence").items()},
        confidence=float(row["regime_confidence"]),
        observed_at=row["observed_at"],  # asyncpg returns datetime for timestamptz
        model_version=str(row["model_version"]),
    )


async def analyze_canonical_public_pretrade(
    connection: asyncpg.Connection,
    *,
    symbol: str,
    direction: str,
    entry: float,
    stop: float,
    target: float,
    position_size: float,
    horizon: str,
    max_age_seconds: int = 30,
) -> dict[str, Any]:
    """Run the real deterministic pretrade engine from durable observed evidence.

    This path is market-level only. Authenticated private portfolio/execution
    effects are intentionally absent until owner-scoped OAuth state is wired.
    """
    row = await load_latest_pretrade_evidence_snapshot(
        connection,
        symbol=symbol,
        max_age_seconds=max_age_seconds,
    )
    if row is None:
        raise VetoEvidenceUnavailable(
            f"No fresh canonical pretrade evidence snapshot exists for {symbol}."
        )

    normalized_direction = direction.strip().upper()
    if normalized_direction not in {"LONG", "SHORT"}:
        raise ValueError("direction must be LONG or SHORT")

    proposal = TradeProposal(
        instrument_id=str(row["instrument_id"]),
        direction=Direction(normalized_direction),
        entry=entry,
        stop=stop,
        target=target,
        position_size=position_size,
        account_size=None,
        horizon=horizon,
        strategy_tag="chatgpt-public",
        existing_position=False,
    )

    decision = analyze_pretrade(
        proposal=proposal,
        admission_context=_admission_context(row),
        regime=_regime(row),
        evidence=_evidence(row),
        event=None,
        execution=None,
        portfolio=None,
    )

    await persist_structured_decision(
        connection,
        decision,
        user_id=None,
        privacy_scope="PUBLIC_MARKET",
        feature_snapshot_reference=str(row["source_feature_snapshot"]),
    )

    brief = build_chatgpt_decision_brief(decision).to_dict()
    brief.update(
        {
            "status": "CANONICAL_PUBLIC_DECISION",
            "engine": PRETRADE_ENGINE_VERSION,
            "adapter_version": CANONICAL_CHATGPT_VERSION,
            "evidence_snapshot_id": str(row["snapshot_id"]),
            "portfolio_scope": "UNOBSERVED_PRIVATE_STATE",
            "execution_scope": "UNOBSERVED_PRIVATE_STATE",
            "boundary": (
                "Canonical deterministic VETO pretrade decision from fresh observed market evidence. "
                "No private portfolio or account execution state was used, and no trade was placed."
            ),
        }
    )
    return brief
