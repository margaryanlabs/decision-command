from __future__ import annotations

import uuid
from dataclasses import asdict, dataclass, field
from datetime import datetime, timedelta, timezone
from enum import StrEnum
from typing import Any, Mapping


DECISION_SCHEMA_VERSION = "decision-object-v1"


class DecisionState(StrEnum):
    ENTER = "ENTER"
    WAIT = "WAIT"
    REDUCE = "REDUCE"
    EXIT = "EXIT"
    VETO = "VETO"
    UNAVAILABLE = "DECISION_UNAVAILABLE"


class Direction(StrEnum):
    LONG = "LONG"
    SHORT = "SHORT"


class TriggerOperator(StrEnum):
    GT = "gt"
    GTE = "gte"
    LT = "lt"
    LTE = "lte"
    BETWEEN = "between"
    EQ = "eq"


@dataclass(slots=True, frozen=True)
class TradeProposal:
    instrument_id: str
    direction: Direction
    entry: float
    stop: float
    target: float
    position_size: float
    account_size: float | None
    horizon: str
    strategy_tag: str | None = None
    existing_position: bool = False

    @property
    def risk_reward(self) -> float | None:
        risk = abs(self.entry - self.stop)
        reward = abs(self.target - self.entry)
        return None if risk <= 0 else reward / risk

    @property
    def planned_risk_amount(self) -> float | None:
        if self.entry <= 0:
            return None
        return self.position_size * abs(self.entry - self.stop) / self.entry


@dataclass(slots=True, frozen=True)
class FactorContribution:
    factor: str
    contribution: float
    evidence: str
    feature_version: str
    quality: float


@dataclass(slots=True, frozen=True)
class ReconsiderationCondition:
    condition_id: str
    metric: str
    operator: TriggerOperator
    threshold: float | str | tuple[float, float]
    current_value: float | str | None
    description: str
    source: str
    calculation_version: str

    def evaluate(self, current: Any) -> bool:
        if current is None:
            return False
        if self.operator is TriggerOperator.EQ:
            return str(current) == str(self.threshold)
        if self.operator is TriggerOperator.BETWEEN:
            if not isinstance(self.threshold, tuple) or len(self.threshold) != 2:
                return False
            try:
                value = float(current)
                return float(self.threshold[0]) <= value <= float(self.threshold[1])
            except (TypeError, ValueError):
                return False
        try:
            value = float(current)
            threshold = float(self.threshold)
        except (TypeError, ValueError):
            return False
        return {
            TriggerOperator.GT: value > threshold,
            TriggerOperator.GTE: value >= threshold,
            TriggerOperator.LT: value < threshold,
            TriggerOperator.LTE: value <= threshold,
        }.get(self.operator, False)


@dataclass(slots=True, frozen=True)
class ConfidenceDecomposition:
    overall: float
    data_quality: float
    model_agreement: float
    sample_support: float
    regime_certainty: float
    feature_reliability: float
    label: str


@dataclass(slots=True, frozen=True)
class ExpectedValueEstimate:
    expected_return_bps: float
    expected_r: float | None
    lower_bps: float
    upper_bps: float
    sample_size: int
    calibrated: bool
    fees_bps: float
    slippage_bps: float
    market_impact_bps: float
    methodology_version: str


@dataclass(slots=True)
class StructuredDecision:
    decision_id: str
    proposal: TradeProposal
    created_at: datetime
    expires_at: datetime
    last_evaluated_at: datetime
    regime_probabilities: dict[str, float]
    factor_scores: list[FactorContribution]
    decision: DecisionState
    confidence: ConfidenceDecomposition
    evidence: list[dict[str, Any]]
    counter_evidence: list[str]
    risks: list[str]
    reconsideration_conditions: list[ReconsiderationCondition]
    event_risk: dict[str, Any]
    execution_analysis: dict[str, Any]
    portfolio_effect: dict[str, Any]
    data_quality: dict[str, Any]
    model_version: str
    calculation_version: str
    expected_value: ExpectedValueEstimate | None = None
    schema_version: str = DECISION_SCHEMA_VERSION
    market_change_indicator: float = 0.0
    stale: bool = False

    def to_dict(self) -> dict[str, Any]:
        payload = asdict(self)
        payload["created_at"] = self.created_at.isoformat()
        payload["expires_at"] = self.expires_at.isoformat()
        payload["last_evaluated_at"] = self.last_evaluated_at.isoformat()
        payload["decision"] = self.decision.value
        payload["proposal"]["direction"] = self.proposal.direction.value
        for condition in payload["reconsideration_conditions"]:
            condition["operator"] = condition["operator"].value
        return payload


def decompose_confidence(
    *,
    data_quality: float,
    model_agreement: float,
    sample_size: int,
    required_sample: int,
    regime_certainty: float,
    feature_reliability: float,
) -> ConfidenceDecomposition:
    sample_support = min(100.0, 100.0 * max(0, sample_size) / max(1, required_sample))
    components = (
        max(0.0, min(100.0, data_quality)),
        max(0.0, min(100.0, model_agreement)),
        sample_support,
        max(0.0, min(100.0, regime_certainty)),
        max(0.0, min(100.0, feature_reliability)),
    )
    # A low critical component must pull confidence down; a plain arithmetic
    # average could hide a broken feed behind model agreement.
    weighted = (
        components[0] * 0.30
        + components[1] * 0.20
        + components[2] * 0.20
        + components[3] * 0.15
        + components[4] * 0.15
    )
    overall = min(weighted, min(components) + 28.0)
    label = "HIGH" if overall >= 75 else "MODERATE" if overall >= 55 else "LOW"
    return ConfidenceDecomposition(
        round(overall, 1),
        round(components[0], 1),
        round(components[1], 1),
        round(components[2], 1),
        round(components[3], 1),
        round(components[4], 1),
        label,
    )


def _validity(horizon: str) -> timedelta:
    return {
        "scalp": timedelta(minutes=2),
        "5m": timedelta(minutes=2),
        "15m": timedelta(minutes=5),
        "1h": timedelta(minutes=15),
        "4h": timedelta(hours=1),
        "24h": timedelta(hours=4),
        "swing": timedelta(hours=4),
    }.get(horizon.lower(), timedelta(minutes=5))


def select_decision_state(
    *,
    proposal: TradeProposal,
    data_quality_status: str,
    hard_vetoes: list[str],
    review_reasons: list[str],
    admission_score: float,
    portfolio_limit_breached: bool,
    thesis_invalidated: bool = False,
) -> DecisionState:
    if data_quality_status == "INVALID":
        return DecisionState.UNAVAILABLE
    if thesis_invalidated and proposal.existing_position:
        return DecisionState.EXIT
    if hard_vetoes:
        return DecisionState.VETO
    if portfolio_limit_breached:
        return DecisionState.REDUCE if proposal.existing_position else DecisionState.VETO
    if review_reasons:
        return DecisionState.WAIT
    if admission_score >= 64.0:
        return DecisionState.ENTER
    return DecisionState.WAIT


def evaluate_reconsideration_conditions(
    conditions: list[ReconsiderationCondition],
    current_metrics: Mapping[str, Any],
) -> dict[str, bool]:
    return {
        condition.condition_id: condition.evaluate(current_metrics.get(condition.metric))
        for condition in conditions
    }


def decision_is_stale(
    decision: StructuredDecision,
    *,
    now: datetime | None = None,
    market_change_indicator: float | None = None,
    material_change_threshold: float = 1.0,
) -> bool:
    now = now or datetime.now(timezone.utc)
    if now >= decision.expires_at:
        return True
    change = decision.market_change_indicator if market_change_indicator is None else market_change_indicator
    return abs(change) >= material_change_threshold


def build_structured_decision(
    *,
    proposal: TradeProposal,
    regime_probabilities: Mapping[str, float],
    factors: list[FactorContribution],
    hard_vetoes: list[str],
    review_reasons: list[str],
    risks: list[str],
    counter_evidence: list[str],
    conditions: list[ReconsiderationCondition],
    admission_score: float,
    data_quality_status: str,
    data_quality_score: float,
    model_agreement: float,
    sample_size: int,
    required_sample: int,
    feature_reliability: float,
    portfolio_limit_breached: bool,
    event_risk: dict[str, Any],
    execution_analysis: dict[str, Any],
    portfolio_effect: dict[str, Any],
    data_quality: dict[str, Any],
    model_version: str,
    calculation_version: str,
    evidence: list[dict[str, Any]],
    expected_value: ExpectedValueEstimate | None = None,
    thesis_invalidated: bool = False,
    now: datetime | None = None,
) -> StructuredDecision:
    now = now or datetime.now(timezone.utc)
    ordered = sorted((float(value) for value in regime_probabilities.values()), reverse=True)
    regime_certainty = ordered[0] - ordered[1] + 50.0 if len(ordered) >= 2 else (ordered[0] if ordered else 0.0)
    confidence = decompose_confidence(
        data_quality=data_quality_score,
        model_agreement=model_agreement,
        sample_size=sample_size,
        required_sample=required_sample,
        regime_certainty=regime_certainty,
        feature_reliability=feature_reliability,
    )
    state = select_decision_state(
        proposal=proposal,
        data_quality_status=data_quality_status,
        hard_vetoes=hard_vetoes,
        review_reasons=review_reasons,
        admission_score=admission_score,
        portfolio_limit_breached=portfolio_limit_breached,
        thesis_invalidated=thesis_invalidated,
    )
    return StructuredDecision(
        decision_id=str(uuid.uuid4()),
        proposal=proposal,
        created_at=now,
        expires_at=now + _validity(proposal.horizon),
        last_evaluated_at=now,
        regime_probabilities=dict(regime_probabilities),
        factor_scores=factors,
        decision=state,
        confidence=confidence,
        evidence=evidence,
        counter_evidence=counter_evidence,
        risks=risks,
        reconsideration_conditions=conditions,
        event_risk=event_risk,
        execution_analysis=execution_analysis,
        portfolio_effect=portfolio_effect,
        data_quality=data_quality,
        model_version=model_version,
        calculation_version=calculation_version,
        expected_value=expected_value,
    )
