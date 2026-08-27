from __future__ import annotations

from dataclasses import dataclass
from typing import Mapping

PLAYBOOK_VERSION = "enterprise-remediation-v1"


@dataclass(frozen=True, slots=True)
class RemediationRecommendation:
    playbook_id: str
    severity: str
    title: str
    recommended_actions: tuple[str, ...]
    evidence_required: tuple[str, ...]
    stop_conditions: tuple[str, ...]
    confidence: str
    methodology_version: str = PLAYBOOK_VERSION


def recommend_remediation(signals: Mapping[str, object]) -> RemediationRecommendation | None:
    sla_state = str(signals.get("sla_state") or "")
    renewal_state = str(signals.get("renewal_state") or "")
    health_state = str(signals.get("health_state") or "")
    entitlement_breaches = int(signals.get("entitlement_breaches") or 0)
    value_status = str(signals.get("value_status") or "")

    if sla_state == "BREACH":
        return RemediationRecommendation(
            playbook_id="SLA_BREACH_RECOVERY",
            severity="HIGH",
            title="Stabilize service before commercial action",
            recommended_actions=(
                "Confirm breached metric and incident window from observed SLA evidence.",
                "Identify runtime/data dependency responsible for the breach.",
                "Open or update an operator case and assign a technical owner.",
                "Pause expansion or renewal upsell until the SLA returns to a stable observed state.",
                "Re-measure the same SLA window after remediation before declaring recovery.",
            ),
            evidence_required=("observed_sla_assessment", "runtime_or_data_incident", "post_remediation_measurement"),
            stop_conditions=("sla_state_returns_healthy", "root_cause_unverified"),
            confidence="HIGH",
        )

    if renewal_state == "CHURN_RISK" or health_state == "CRITICAL":
        return RemediationRecommendation(
            playbook_id="CHURN_RISK_RECOVERY",
            severity="CRITICAL" if health_state == "CRITICAL" else "HIGH",
            title="Recover trust before renewal discussion",
            recommended_actions=(
                "Review the latest health, SLA and attributed value evidence together.",
                "Identify the strongest verified cause of churn risk rather than assuming price sensitivity.",
                "Assign an account owner and document a time-bounded remediation plan.",
                "Resolve service/value gaps before presenting renewal or expansion terms.",
                "Schedule a human review once the underlying evidence has materially improved.",
            ),
            evidence_required=("customer_health", "renewal_assessment", "attributed_value_evidence"),
            stop_conditions=("customer_health_improves", "renewal_state_no_longer_churn_risk"),
            confidence="HIGH" if renewal_state == "CHURN_RISK" else "MEDIUM",
        )

    if entitlement_breaches > 0:
        return RemediationRecommendation(
            playbook_id="ENTITLEMENT_PRESSURE",
            severity="MEDIUM",
            title="Resolve entitlement pressure without silent overage",
            recommended_actions=(
                "Verify whether usage is legitimate demand or a telemetry/configuration error.",
                "Document the exact entitlement being exceeded and the observed utilization window.",
                "If legitimate, prepare an expansion review; do not change limits automatically.",
                "If not legitimate, remediate configuration and re-measure usage before commercial action.",
            ),
            evidence_required=("usage_snapshot", "active_entitlements"),
            stop_conditions=("usage_returns_within_entitlement", "human_expansion_review_completed"),
            confidence="MEDIUM",
        )

    if value_status in {"DETERIORATING", "NEGATIVE"}:
        return RemediationRecommendation(
            playbook_id="VALUE_EVIDENCE_DROPOFF",
            severity="MEDIUM",
            title="Investigate decision-value deterioration",
            recommended_actions=(
                "Compare recent attributed outcomes with the prior qualified window.",
                "Separate thesis, execution and market-outcome attribution before changing the model.",
                "Check regime concentration and execution-quality degradation.",
                "Keep model changes shadow-only until the cause is verified.",
            ),
            evidence_required=("attributed_outcomes", "decision_quality", "regime_breakdown"),
            stop_conditions=("cause_verified", "value_evidence_recovers"),
            confidence="MEDIUM",
        )

    return None
