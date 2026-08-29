from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass
from datetime import datetime, timezone
from enum import StrEnum
from typing import Any, Mapping

DECISION_EVIDENCE_PASSPORT_VERSION = "decision-evidence-passport-v1"


class DecisionPassportState(StrEnum):
    PRE_DECISION_ONLY = "PRE_DECISION_ONLY"
    PARTIAL_CLOSED_LOOP = "PARTIAL_CLOSED_LOOP"
    OUTCOME_OBSERVED = "OUTCOME_OBSERVED"


@dataclass(frozen=True, slots=True)
class DecisionRecordEvidence:
    decision_id: str
    decision_version: int
    instrument_id: str
    direction: str
    decision: str
    confidence: float
    horizon: str
    strategy_tag: str | None
    model_version: str
    calculation_version: str
    schema_version: str
    feature_snapshot_reference: str
    created_at: datetime
    expires_at: datetime
    privacy_scope: str


@dataclass(frozen=True, slots=True)
class ClosedLoopEvidence:
    trace_id: str
    decision_id: str
    intelligence_assessment_id: str | None
    allocation_assessment_id: str | None
    execution_plan_id: str | None
    execution_outcome_id: str | None
    market_outcome_id: str | None
    expected_edge_bps: float | None
    approved_notional_usd: float | None
    predicted_execution_cost_bps: float | None
    realized_execution_cost_bps: float | None
    forward_return_bps: float | None
    net_edge_bps: float | None
    edge_stage: str
    updated_at: datetime


@dataclass(frozen=True, slots=True)
class DecisionEvidencePassport:
    passport_key: str
    state: DecisionPassportState
    decision_id: str
    decision_version: int
    model_version: str
    feature_snapshot_reference: str
    predecision_evidence_locked: bool
    outcome_separated_from_predecision: bool
    closed_loop_complete: bool
    trace_id: str | None
    market_outcome_id: str | None
    grants_execution_authority: bool = False
    grants_model_promotion_authority: bool = False
    proves_profitability: bool = False
    version: str = DECISION_EVIDENCE_PASSPORT_VERSION


def _utc(value: datetime) -> datetime:
    return value.astimezone(timezone.utc) if value.tzinfo is not None else value.replace(tzinfo=timezone.utc)


def _timestamp(value: datetime) -> str:
    return _utc(value).isoformat()


def _validate_decision(row: DecisionRecordEvidence) -> None:
    required = {
        "decision_id": row.decision_id,
        "instrument_id": row.instrument_id,
        "direction": row.direction,
        "decision": row.decision,
        "horizon": row.horizon,
        "model_version": row.model_version,
        "calculation_version": row.calculation_version,
        "schema_version": row.schema_version,
        "feature_snapshot_reference": row.feature_snapshot_reference,
        "privacy_scope": row.privacy_scope,
    }
    empty = [name for name, value in required.items() if not str(value).strip()]
    if empty:
        raise ValueError(f"required decision evidence is empty: {sorted(empty)}")
    if row.decision_version <= 0:
        raise ValueError("decision_version must be positive")
    if not 0.0 <= float(row.confidence) <= 100.0:
        raise ValueError("confidence must be within 0..100")
    if _utc(row.expires_at) <= _utc(row.created_at):
        raise ValueError("decision evidence expires_at must follow created_at")


def _validate_trace(decision: DecisionRecordEvidence, trace: ClosedLoopEvidence) -> None:
    if not trace.trace_id.strip():
        raise ValueError("trace_id is required")
    if trace.decision_id != decision.decision_id:
        raise ValueError("closed-loop decision_id does not match decision record")
    if _utc(trace.updated_at) < _utc(decision.created_at):
        raise ValueError("closed-loop evidence predates the decision")


def _state(trace: ClosedLoopEvidence | None) -> DecisionPassportState:
    if trace is None:
        return DecisionPassportState.PRE_DECISION_ONLY
    if (
        trace.market_outcome_id
        and trace.forward_return_bps is not None
        and trace.net_edge_bps is not None
    ):
        return DecisionPassportState.OUTCOME_OBSERVED
    return DecisionPassportState.PARTIAL_CLOSED_LOOP


def _passport_payload(
    decision: DecisionRecordEvidence,
    trace: ClosedLoopEvidence | None,
) -> dict[str, Any]:
    return {
        "decision": {
            "decision_id": decision.decision_id,
            "decision_version": decision.decision_version,
            "instrument_id": decision.instrument_id,
            "direction": decision.direction,
            "decision": decision.decision,
            "confidence": round(float(decision.confidence), 8),
            "horizon": decision.horizon,
            "strategy_tag": decision.strategy_tag,
            "model_version": decision.model_version,
            "calculation_version": decision.calculation_version,
            "schema_version": decision.schema_version,
            "feature_snapshot_reference": decision.feature_snapshot_reference,
            "created_at": _timestamp(decision.created_at),
            "expires_at": _timestamp(decision.expires_at),
            "privacy_scope": decision.privacy_scope,
        },
        "closed_loop": None
        if trace is None
        else {
            "trace_id": trace.trace_id,
            "decision_id": trace.decision_id,
            "intelligence_assessment_id": trace.intelligence_assessment_id,
            "allocation_assessment_id": trace.allocation_assessment_id,
            "execution_plan_id": trace.execution_plan_id,
            "execution_outcome_id": trace.execution_outcome_id,
            "market_outcome_id": trace.market_outcome_id,
            "expected_edge_bps": trace.expected_edge_bps,
            "approved_notional_usd": trace.approved_notional_usd,
            "predicted_execution_cost_bps": trace.predicted_execution_cost_bps,
            "realized_execution_cost_bps": trace.realized_execution_cost_bps,
            "forward_return_bps": trace.forward_return_bps,
            "net_edge_bps": trace.net_edge_bps,
            "edge_stage": trace.edge_stage,
            "updated_at": _timestamp(trace.updated_at),
        },
        "version": DECISION_EVIDENCE_PASSPORT_VERSION,
    }


def build_decision_evidence_passport(
    decision: DecisionRecordEvidence,
    trace: ClosedLoopEvidence | None = None,
) -> DecisionEvidencePassport:
    """Bind immutable pre-decision lineage to later closed-loop evidence.

    This passport is an audit artifact. It deliberately does not call one good
    outcome "proof", does not grant model promotion authority, and cannot enable
    execution. Pre-decision evidence remains conceptually separated from data that
    became known after the decision.
    """
    _validate_decision(decision)
    if trace is not None:
        _validate_trace(decision, trace)

    state = _state(trace)
    payload = _passport_payload(decision, trace)
    key = hashlib.sha256(
        json.dumps(payload, sort_keys=True, separators=(",", ":")).encode()
    ).hexdigest()
    complete = state is DecisionPassportState.OUTCOME_OBSERVED

    return DecisionEvidencePassport(
        passport_key=key,
        state=state,
        decision_id=decision.decision_id,
        decision_version=decision.decision_version,
        model_version=decision.model_version,
        feature_snapshot_reference=decision.feature_snapshot_reference,
        predecision_evidence_locked=True,
        outcome_separated_from_predecision=True,
        closed_loop_complete=complete,
        trace_id=trace.trace_id if trace is not None else None,
        market_outcome_id=trace.market_outcome_id if trace is not None else None,
    )
