from __future__ import annotations

from dataclasses import dataclass, replace
from datetime import datetime, timezone
from math import isfinite
from typing import Mapping

from .admission import AdmissionContext, AdmissionPolicy, evaluate_trade_admission
from .decision_object import (
    FactorContribution,
    ReconsiderationCondition,
    StructuredDecision,
    TradeProposal,
    TriggerOperator,
    build_structured_decision,
)
from .event_risk import EventRiskAssessment
from .execution_engine import ExecutionAssessment, ExecutionSide
from .portfolio_risk import PortfolioImpact
from .regime import RegimeSnapshot
from .user_risk import UserRiskContext, assess_user_risk


PRETRADE_ENGINE_VERSION = "pretrade-decision-v3-user-risk"


@dataclass(slots=True, frozen=True)
class PreTradeEvidence:
    features: Mapping[str, float | str | bool | None]
    feature_versions: Mapping[str, str]
    feature_quality: Mapping[str, float]
    lineage: Mapping[str, tuple[str, ...]]
    sample_size: int
    required_sample: int
    model_agreement: float


def _factor_version(evidence: PreTradeEvidence, *names: str) -> str:
    versions = sorted(
        {evidence.feature_versions[name] for name in names if name in evidence.feature_versions}
    )
    return "+".join(versions) if versions else "unversioned-input"


def _factor_quality(evidence: PreTradeEvidence, *names: str) -> float:
    qualities = [evidence.feature_quality[name] for name in names if name in evidence.feature_quality]
    return sum(qualities) / len(qualities) if qualities else 0.0


def _decomposition(
    result_factors: Mapping[str, float],
    confidence: float,
    evidence: PreTradeEvidence,
) -> list[FactorContribution]:
    scale = max(0.0, min(1.0, confidence))
    specs = (
        ("Structure / flow", "microstructure", 0.306, ("order_flow_imbalance", "microprice_edge_bps", "depth_imbalance")),
        ("Derivatives / crowding", "crowding", 0.162, ("funding_z", "oi_shock_z", "basis_z")),
        ("Macro", "macro", 0.198, ("macro_impulse_z", "dollar_impulse_z", "real_yield_impulse_z")),
        ("Positioning / flows", "positioning", 0.108, ("institutional_positioning_z", "flow_impulse_z")),
        ("Liquidity / volatility", "liquidity_penalty", -1.0, ("spread_bps", "liquidity_vacuum_z", "volatility_shock_z")),
        ("Event risk", "event_penalty", -1.0, ("scheduled_event_risk", "geopolitical_event_risk")),
        ("Portfolio", "portfolio_penalty", -0.35, ("portfolio_risk_pct", "concentration_pct", "correlated_exposure_pct")),
    )
    factors: list[FactorContribution] = []
    for label, key, coefficient, inputs in specs:
        raw = float(result_factors.get(key, 0.0))
        contribution = raw * coefficient * scale
        factors.append(
            FactorContribution(
                label,
                round(contribution, 2),
                f"{key}={raw:.2f}; confidence-adjusted deterministic contribution",
                _factor_version(evidence, *inputs),
                round(_factor_quality(evidence, *inputs), 1),
            )
        )
    return factors


def _condition(
    condition_id: str,
    metric: str,
    operator: TriggerOperator,
    threshold: float | str | tuple[float, float],
    current: float | str | None,
    description: str,
    evidence: PreTradeEvidence,
) -> ReconsiderationCondition:
    return ReconsiderationCondition(
        condition_id,
        metric,
        operator,
        threshold,
        current,
        description,
        "feature_store",
        evidence.feature_versions.get(metric, PRETRADE_ENGINE_VERSION),
    )


def _reconsideration_conditions(
    *,
    proposal: TradeProposal,
    admission: AdmissionContext,
    result_hard_vetoes: list[str],
    result_reviews: list[str],
    required_edge_bps: float,
    event: EventRiskAssessment | None,
    evidence: PreTradeEvidence,
) -> list[ReconsiderationCondition]:
    rows: list[ReconsiderationCondition] = []
    if "DATA_QUALITY_OUTSIDE_BOUNDARY" in result_hard_vetoes:
        rows.append(_condition("data-quality-recovered", "data_quality_score", TriggerOperator.GTE, 72.0, admission.data_quality_score, "Data quality recovers above the production boundary", evidence))
    if "VENUE_HEALTH_OUTSIDE_BOUNDARY" in result_hard_vetoes:
        rows.append(_condition("venue-health-recovered", "venue_health_score", TriggerOperator.GTE, 70.0, admission.venue_health_score, "Venue reliability recovers above the production boundary", evidence))
    if "EVIDENCE_NOT_TIME_TRUSTED" in result_hard_vetoes:
        rows.append(_condition("evidence-refreshed", "evidence_age_seconds", TriggerOperator.LTE, 20.0, admission.evidence_age_seconds, "Critical evidence is refreshed inside the trusted window", evidence))
    if "EVENT_RISK_WINDOW" in result_hard_vetoes or (event and event.wait_required):
        rows.append(_condition("event-window-cleared", "event_risk", TriggerOperator.LT, 0.78, max(admission.scheduled_event_risk or 0.0, admission.geopolitical_event_risk or 0.0), "The verified high-impact event window has cleared", evidence))
    if "EDGE_DOES_NOT_CLEAR_COST_AND_RISK_HURDLE" in result_reviews:
        rows.append(_condition("edge-clears-costs", "directional_edge_bps", TriggerOperator.GTE, required_edge_bps, None if admission.forecast_edge_bps is None else (admission.forecast_edge_bps if proposal.direction.value == "LONG" else -admission.forecast_edge_bps), "Calibrated edge clears spread, slippage and policy buffer", evidence))
    if abs(admission.funding_z) >= 2.0:
        rows.append(_condition("funding-normalized", "funding_z", TriggerOperator.BETWEEN, (-1.0, 1.0), admission.funding_z, "Funding returns to a non-crowded band", evidence))
    spot_confirmation = evidence.features.get("spot_flow_confirmation")
    if isinstance(spot_confirmation, (int, float)) and (
        (proposal.direction.value == "LONG" and spot_confirmation <= 0)
        or (proposal.direction.value == "SHORT" and spot_confirmation >= 0)
    ):
        operator = TriggerOperator.GT if proposal.direction.value == "LONG" else TriggerOperator.LT
        rows.append(_condition("spot-flow-confirms", "spot_flow_confirmation", operator, 0.0, float(spot_confirmation), "Independent spot flow confirms the proposed direction", evidence))
    return rows


def analyze_pretrade(
    *,
    proposal: TradeProposal,
    admission_context: AdmissionContext,
    regime: RegimeSnapshot,
    evidence: PreTradeEvidence,
    event: EventRiskAssessment | None = None,
    execution: ExecutionAssessment | None = None,
    portfolio: PortfolioImpact | None = None,
    policy: AdmissionPolicy | None = None,
    thesis_invalidated: bool = False,
    user_risk: UserRiskContext | None = None,
    principal_id: str | None = None,
    require_user_risk: bool = False,
    now: datetime | None = None,
) -> StructuredDecision:
    policy = policy or AdmissionPolicy()
    now = now or datetime.now(timezone.utc)
    if now.utcoffset() is None:
        raise ValueError("Decision time must be timezone-aware")
    market_result = evaluate_trade_admission(admission_context, proposal.direction.value, policy)
    execution_reason = None
    execution_caution = False
    if execution:
        expected_side = ExecutionSide.BUY if proposal.direction.value == "LONG" else ExecutionSide.SELL
        if execution.instrument_id != proposal.instrument_id or execution.side != expected_side:
            execution_reason = "EXECUTION_IDENTITY_MISMATCH"
        elif not isfinite(execution.requested_notional_usd) or abs(execution.requested_notional_usd - proposal.position_size) > 0.01:
            execution_reason = "EXECUTION_SIZE_MISMATCH"
        elif execution.observed_at.utcoffset() is None or not 0 <= (now - execution.observed_at).total_seconds() <= 5:
            execution_reason = "EXECUTION_STALE"
        elif not isfinite(execution.quality) or not 50 <= execution.quality <= 100 or execution.total_execution_cost_bps is None or not isfinite(execution.total_execution_cost_bps) or execution.total_execution_cost_bps < 0:
            execution_reason = "EXECUTION_UNAVAILABLE"
        elif not isfinite(execution.fill_ratio) or not 0.999999 <= execution.fill_ratio <= 1:
            execution_reason = "EXECUTION_INSUFFICIENT_LIQUIDITY"
        elif not isfinite(execution.filled_notional_usd) or abs(execution.filled_notional_usd - execution.requested_notional_usd * execution.fill_ratio) > 0.01:
            execution_reason = "EXECUTION_INVALID_FILL"
        elif execution.state not in {"EXECUTABLE", "CAUTION"}:
            execution_reason = "EXECUTION_" + execution.state
        elif execution.total_execution_cost_bps > 25:
            execution_reason = "EXECUTION_HIGH_IMPACT"
        else:
            # Re-evaluate the existing admission formula using observed costs.
            admission_context = replace(admission_context, expected_slippage_bps=max(
                admission_context.expected_slippage_bps, execution.total_execution_cost_bps))
            execution_caution = execution.state == "CAUTION" or execution.total_execution_cost_bps > 10
    result = evaluate_trade_admission(
        admission_context, proposal.direction.value, policy
    )
    market_action = market_result.decision
    hard_vetoes = list(result.hard_vetoes)
    review_reasons = list(result.review_reasons)
    user_gate = assess_user_risk(user_risk, principal_id=principal_id, proposal=proposal,
                                now=now, required=require_user_risk)
    if user_gate["state"] in {"VETO", "UNAVAILABLE"}:
        hard_vetoes.extend(user_gate["reasons"])
    if event and event.wait_required:
        hard_vetoes.append("VERIFIED_EVENT_RISK_WINDOW")
    if execution_reason:
        hard_vetoes.append(execution_reason)
    elif execution_caution:
        review_reasons.append("EXECUTION_CAUTION")
    factors = _decomposition(result.factors, result.confidence, evidence)
    conditions = _reconsideration_conditions(
        proposal=proposal,
        admission=admission_context,
        result_hard_vetoes=result.hard_vetoes,
        result_reviews=result.review_reasons,
        required_edge_bps=result.required_edge_bps,
        event=event,
        evidence=evidence,
    )
    if execution_reason or execution_caution:
        conditions.append(_condition("execution-recovered", "execution_state", TriggerOperator.EQ,
            "EXECUTABLE", execution_reason or execution.state,
            "Fresh execution evidence for this instrument, direction and size clears the cost and liquidity gate", evidence))
    execution_payload = (
        {
            "state": execution.state,
            "market_decision": market_action,
            "gate": "VETO" if execution_reason else "WAIT" if execution_caution else "PASS",
            "gate_reason": execution_reason,
            "instrument_id": execution.instrument_id,
            "side": str(execution.side) if execution.side else None,
            "observed_at": execution.observed_at.isoformat(),
            "quality": execution.quality,
            "requested_notional_usd": execution.requested_notional_usd,
            "fill_ratio": execution.fill_ratio,
            "slippage_bps": execution.slippage_bps,
            "fees_bps": execution.fees_bps,
            "total_execution_cost_bps": execution.total_execution_cost_bps,
            "liquidity_fragmentation": execution.liquidity_fragmentation,
            "recommended_venues": [
                {
                    "venue": route.venue,
                    "notional_usd": route.notional_usd,
                    "effective_cost_bps": route.effective_cost_bps,
                }
                for route in execution.recommended_venues
            ],
            "model_version": execution.model_version,
        }
        if execution
        else {"state": "UNOBSERVED"}
    )
    portfolio_payload = (
        {
            "gross_leverage_before": portfolio.gross_leverage_before,
            "gross_leverage_after": portfolio.gross_leverage_after,
            "asset_concentration_after": portfolio.asset_concentration_after,
            "asset_concentration_before": portfolio.asset_concentration_before,
            "asset_net_concentration_after": portfolio.asset_net_concentration_after,
            "incremental_factor_exposure": portfolio.incremental_factor_exposure,
            "warnings": list(portfolio.warnings),
            "calculation_version": portfolio.calculation_version,
        }
        if portfolio
        else {"state": "UNOBSERVED"}
    )
    event_payload = (
        {
            "severity": event.severity.value,
            "nearest_event_id": event.nearest_event_id,
            "minutes_until": event.minutes_until,
            "wait_required": event.wait_required,
            "evidence": list(event.evidence),
            "source_references": list(event.source_references),
            "calculation_version": event.calculation_version,
        }
        if event
        else {"severity": "UNOBSERVED"}
    )
    # Private callers must persist this decision through their owner-scoped path.
    # No account identifiers or raw behavior history enter this payload.
    portfolio_payload["user_risk_gate"] = user_gate
    portfolio_payload["market_decision"] = market_action
    risks = [*hard_vetoes, *review_reasons]
    if execution and execution.state != "EXECUTABLE":
        risks.append(f"EXECUTION_{execution.state}")
    if portfolio:
        risks.extend(portfolio.warnings)
    counter_evidence = [
        condition.description
        for condition in conditions
        if not condition.evaluate(condition.current_value)
    ]
    structured_evidence = [
        {
            "feature": name,
            "value": value,
            "version": evidence.feature_versions.get(name),
            "quality": evidence.feature_quality.get(name),
            "lineage": list(evidence.lineage.get(name, ())),
        }
        for name, value in evidence.features.items()
    ]
    return build_structured_decision(
        proposal=proposal,
        regime_probabilities=regime.probabilities,
        factors=factors,
        hard_vetoes=hard_vetoes,
        review_reasons=review_reasons,
        risks=risks,
        counter_evidence=counter_evidence,
        conditions=conditions,
        admission_score=result.score,
        data_quality_status=admission_context.data_quality,
        data_quality_score=admission_context.data_quality_score,
        model_agreement=evidence.model_agreement,
        sample_size=evidence.sample_size,
        required_sample=evidence.required_sample,
        feature_reliability=(
            sum(evidence.feature_quality.values()) / len(evidence.feature_quality)
            if evidence.feature_quality
            else 0.0
        ),
        portfolio_limit_breached=portfolio.limit_breached if portfolio else False,
        event_risk=event_payload,
        execution_analysis=execution_payload,
        portfolio_effect=portfolio_payload,
        data_quality={
            "status": admission_context.data_quality,
            "score": admission_context.data_quality_score,
            "venue_health_score": admission_context.venue_health_score,
            "time_integrity_score": admission_context.time_integrity_score,
        },
        model_version=PRETRADE_ENGINE_VERSION,
        calculation_version=PRETRADE_ENGINE_VERSION,
        evidence=structured_evidence,
        expected_value=None,
        thesis_invalidated=thesis_invalidated,
        now=now,
    )
