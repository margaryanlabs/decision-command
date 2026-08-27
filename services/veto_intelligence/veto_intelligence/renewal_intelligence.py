from __future__ import annotations

from dataclasses import dataclass

RENEWAL_INTELLIGENCE_VERSION = "renewal-expansion-v1"


@dataclass(slots=True, frozen=True)
class RenewalInputs:
    contract_state: str
    sla_state: str
    renewal_risk: str
    user_utilization: float | None
    account_utilization: float | None
    asset_utilization: float | None
    api_utilization: float | None
    decision_quality_status: str | None
    decision_quality_score: float | None
    positive_net_edge_rate: float | None
    entitlement_breach_count: int = 0


@dataclass(slots=True, frozen=True)
class RenewalAssessment:
    state: str
    expansion_candidates: tuple[str, ...]
    reasons: tuple[str, ...]
    methodology_version: str = RENEWAL_INTELLIGENCE_VERSION


def _near_limit(value: float | None) -> bool:
    return value is not None and value >= 0.80


def assess_renewal(inputs: RenewalInputs) -> RenewalAssessment:
    reasons: list[str] = []
    expansion: list[str] = []

    if inputs.contract_state != "ACTIVE":
        return RenewalAssessment("HOLD", (), ("contract is not ACTIVE",))

    if inputs.sla_state == "BREACH" or inputs.renewal_risk == "HIGH":
        reasons.append("SLA or renewal risk is high")
        return RenewalAssessment("CHURN_RISK", (), tuple(reasons))

    if inputs.entitlement_breach_count >= 3:
        reasons.append("repeated entitlement breaches require review")
        return RenewalAssessment("HOLD", (), tuple(reasons))

    for label, value in (
        ("users", inputs.user_utilization),
        ("accounts", inputs.account_utilization),
        ("assets", inputs.asset_utilization),
        ("api_capacity", inputs.api_utilization),
    ):
        if _near_limit(value):
            expansion.append(label)

    quality_ok = (
        inputs.decision_quality_status == "QUALIFIED"
        and inputs.decision_quality_score is not None
        and inputs.decision_quality_score >= 70
    )
    outcome_ok = inputs.positive_net_edge_rate is None or inputs.positive_net_edge_rate >= 0.50

    if inputs.sla_state == "AT_RISK":
        reasons.append("observed SLA remains at risk")
        return RenewalAssessment("HOLD", tuple(expansion), tuple(reasons))

    if expansion and quality_ok and outcome_ok:
        reasons.append("usage is approaching contracted limits with qualified decision quality")
        return RenewalAssessment("EXPAND", tuple(expansion), tuple(reasons))

    if quality_ok and outcome_ok:
        reasons.append("qualified decision quality and no material SLA breach")
        return RenewalAssessment("RENEW", (), tuple(reasons))

    reasons.append("insufficient value evidence for renewal recommendation")
    return RenewalAssessment("HOLD", tuple(expansion), tuple(reasons))
