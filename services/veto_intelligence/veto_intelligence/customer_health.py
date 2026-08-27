from __future__ import annotations

from dataclasses import dataclass


CUSTOMER_HEALTH_VERSION = "customer-health-v1"


@dataclass(slots=True, frozen=True)
class CustomerHealthInputs:
    contract_state: str
    sla_state: str | None
    renewal_state: str | None
    decision_quality_status: str | None
    decision_quality_score: float | None
    positive_net_edge_rate: float | None
    user_utilization: float | None
    account_utilization: float | None
    asset_utilization: float | None
    api_utilization: float | None
    entitlement_breach_count: int = 0
    open_support_incidents: int = 0


@dataclass(slots=True, frozen=True)
class CustomerHealthAssessment:
    state: str
    score: float | None
    confidence: str
    priority: int
    reasons: tuple[str, ...]
    recommended_operator_action: str
    methodology_version: str = CUSTOMER_HEALTH_VERSION


def _avg(values: list[float]) -> float | None:
    return None if not values else sum(values) / len(values)


def assess_customer_health(i: CustomerHealthInputs) -> CustomerHealthAssessment:
    reasons: list[str] = []
    missing = 0

    if i.contract_state == "SUSPENDED":
        return CustomerHealthAssessment(
            state="CRITICAL", score=0.0, confidence="HIGH", priority=100,
            reasons=("contract_suspended",), recommended_operator_action="RESOLVE_CONTRACT_STATE",
        )

    if i.sla_state is None:
        missing += 1; reasons.append("sla_evidence_missing")
    if i.renewal_state is None:
        missing += 1; reasons.append("renewal_assessment_missing")
    if i.decision_quality_status != "QUALIFIED" or i.decision_quality_score is None:
        missing += 1; reasons.append("decision_quality_not_qualified")

    if i.renewal_state == "CHURN_RISK":
        reasons.append("renewal_churn_risk")
    if i.sla_state == "BREACH":
        reasons.append("sla_breach")
    elif i.sla_state == "AT_RISK":
        reasons.append("sla_at_risk")
    if i.entitlement_breach_count > 0:
        reasons.append("entitlement_breaches")
    if i.open_support_incidents > 0:
        reasons.append("open_support_incidents")

    utilization = _avg([x for x in (
        i.user_utilization, i.account_utilization, i.asset_utilization, i.api_utilization
    ) if x is not None])
    if utilization is None:
        missing += 1; reasons.append("usage_evidence_missing")

    if i.renewal_state == "CHURN_RISK" or i.sla_state == "BREACH" or i.open_support_incidents >= 3:
        score = 25.0
        if i.sla_state == "BREACH": score -= 8
        if i.entitlement_breach_count >= 3: score -= 5
        score=max(0.0,score)
        return CustomerHealthAssessment(
            state="CRITICAL", score=round(score,1), confidence="MEDIUM" if missing else "HIGH",
            priority=95, reasons=tuple(reasons), recommended_operator_action="IMMEDIATE_ACCOUNT_REVIEW",
        )

    base = 70.0
    if i.decision_quality_score is not None:
        base += (i.decision_quality_score - 70.0) * 0.25
    if i.positive_net_edge_rate is not None:
        base += (i.positive_net_edge_rate - 0.5) * 30.0
    if i.sla_state == "AT_RISK": base -= 15
    if i.entitlement_breach_count: base -= min(15, i.entitlement_breach_count * 4)
    if i.open_support_incidents: base -= min(15, i.open_support_incidents * 5)
    if missing: base -= min(20, missing * 5)
    base=max(0.0,min(100.0,base))

    if i.renewal_state == "EXPAND" and base >= 70 and i.sla_state == "HEALTHY":
        state="HEALTHY"; action="EXPANSION_REVIEW"; priority=45
    elif base >= 80 and missing == 0:
        state="HEALTHY"; action="MAINTAIN_AND_MONITOR"; priority=20
    elif base >= 60:
        state="WATCH"; action="ACCOUNT_REVIEW"; priority=55
    else:
        state="AT_RISK"; action="RETENTION_REVIEW"; priority=75

    confidence = "LOW" if missing >= 2 else ("MEDIUM" if missing == 1 else "HIGH")
    return CustomerHealthAssessment(
        state=state, score=round(base,1), confidence=confidence, priority=priority,
        reasons=tuple(reasons), recommended_operator_action=action,
    )
