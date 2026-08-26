from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Mapping

from .decision_object import StructuredDecision


CHATGPT_BRIDGE_VERSION = "veto-chatgpt-bridge-v1"


@dataclass(slots=True, frozen=True)
class ChatGPTDecisionBrief:
    """A compact, model-safe projection of a persisted VETO decision.

    The bridge intentionally exposes decision evidence and uncertainty while
    omitting private implementation state. It never manufactures market data,
    win probabilities, or execution instructions that are not already present
    on the canonical decision object.
    """

    decision_id: str
    instrument_id: str
    direction: str
    horizon: str
    decision: str
    confidence_label: str
    confidence: float
    created_at: str
    expires_at: str
    stale: bool
    risks: tuple[str, ...]
    counter_evidence: tuple[str, ...]
    top_factors: tuple[dict[str, Any], ...]
    reconsideration_conditions: tuple[dict[str, Any], ...]
    data_quality: Mapping[str, Any]
    expected_value: Mapping[str, Any] | None
    model_version: str
    calculation_version: str
    schema_version: str
    bridge_version: str = CHATGPT_BRIDGE_VERSION

    def to_dict(self) -> dict[str, Any]:
        return {
            "decision_id": self.decision_id,
            "instrument_id": self.instrument_id,
            "direction": self.direction,
            "horizon": self.horizon,
            "decision": self.decision,
            "confidence": {
                "label": self.confidence_label,
                "overall": self.confidence,
            },
            "created_at": self.created_at,
            "expires_at": self.expires_at,
            "stale": self.stale,
            "risks": list(self.risks),
            "counter_evidence": list(self.counter_evidence),
            "top_factors": list(self.top_factors),
            "reconsideration_conditions": list(self.reconsideration_conditions),
            "data_quality": dict(self.data_quality),
            "expected_value": None if self.expected_value is None else dict(self.expected_value),
            "versions": {
                "model": self.model_version,
                "calculation": self.calculation_version,
                "schema": self.schema_version,
                "bridge": self.bridge_version,
            },
        }


def _factor_payload(decision: StructuredDecision, limit: int = 6) -> tuple[dict[str, Any], ...]:
    ranked = sorted(decision.factor_scores, key=lambda row: abs(row.contribution), reverse=True)
    return tuple(
        {
            "factor": row.factor,
            "contribution": row.contribution,
            "evidence": row.evidence,
            "quality": row.quality,
            "feature_version": row.feature_version,
        }
        for row in ranked[:limit]
    )


def _condition_payload(decision: StructuredDecision) -> tuple[dict[str, Any], ...]:
    return tuple(
        {
            "condition_id": row.condition_id,
            "metric": row.metric,
            "operator": row.operator.value,
            "threshold": row.threshold,
            "current_value": row.current_value,
            "description": row.description,
            "source": row.source,
            "calculation_version": row.calculation_version,
        }
        for row in decision.reconsideration_conditions
    )


def build_chatgpt_decision_brief(decision: StructuredDecision) -> ChatGPTDecisionBrief:
    """Project a canonical VETO decision into a ChatGPT-safe structured result."""

    expected_value = None
    if decision.expected_value is not None:
        expected_value = {
            "expected_return_bps": decision.expected_value.expected_return_bps,
            "expected_r": decision.expected_value.expected_r,
            "lower_bps": decision.expected_value.lower_bps,
            "upper_bps": decision.expected_value.upper_bps,
            "sample_size": decision.expected_value.sample_size,
            "calibrated": decision.expected_value.calibrated,
            "fees_bps": decision.expected_value.fees_bps,
            "slippage_bps": decision.expected_value.slippage_bps,
            "market_impact_bps": decision.expected_value.market_impact_bps,
            "methodology_version": decision.expected_value.methodology_version,
        }

    return ChatGPTDecisionBrief(
        decision_id=decision.decision_id,
        instrument_id=decision.proposal.instrument_id,
        direction=decision.proposal.direction.value,
        horizon=decision.proposal.horizon,
        decision=decision.decision.value,
        confidence_label=decision.confidence.label,
        confidence=decision.confidence.overall,
        created_at=decision.created_at.isoformat(),
        expires_at=decision.expires_at.isoformat(),
        stale=decision.stale,
        risks=tuple(decision.risks),
        counter_evidence=tuple(decision.counter_evidence),
        top_factors=_factor_payload(decision),
        reconsideration_conditions=_condition_payload(decision),
        data_quality=dict(decision.data_quality),
        expected_value=expected_value,
        model_version=decision.model_version,
        calculation_version=decision.calculation_version,
        schema_version=decision.schema_version,
    )


def unavailable_result(reason: str, *, source: str = "VETO runtime") -> dict[str, Any]:
    """Return a fail-closed result for ChatGPT-facing tools.

    ChatGPT must never turn missing VETO state into a synthetic decision.
    """

    return {
        "status": "DECISION_UNAVAILABLE",
        "reason": reason,
        "sources": [source],
        "bridge_version": CHATGPT_BRIDGE_VERSION,
    }
