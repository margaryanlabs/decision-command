from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone


OPERATOR_COMMAND_VERSION = "enterprise-operator-command-v1"


@dataclass(slots=True, frozen=True)
class AccountSignal:
    contract_id: str
    organization_name: str
    health_state: str
    priority_score: int
    renewal_state: str | None = None
    sla_state: str | None = None
    renewal_due_at: datetime | None = None
    expansion_candidates: tuple[str, ...] = ()
    health_reasons: tuple[str, ...] = ()


@dataclass(slots=True, frozen=True)
class OperatorQueueItem:
    contract_id: str
    organization_name: str
    queue: str
    priority: int
    headline: str
    reasons: tuple[str, ...]
    methodology_version: str = OPERATOR_COMMAND_VERSION


def classify_operator_item(signal: AccountSignal, *, now: datetime | None = None) -> OperatorQueueItem:
    now = now or datetime.now(timezone.utc)
    health = signal.health_state.upper()
    renewal = (signal.renewal_state or "").upper()
    sla = (signal.sla_state or "").upper()
    reasons = list(signal.health_reasons)

    if health == "CRITICAL" or renewal == "CHURN_RISK":
        queue = "CRITICAL_TODAY"
        priority = max(95, signal.priority_score)
        headline = "Immediate account intervention required"
    elif sla == "BREACH":
        queue = "SLA_BREACH"
        priority = max(90, signal.priority_score)
        headline = "Observed SLA breach requires review"
    elif health == "AT_RISK":
        queue = "AT_RISK"
        priority = max(80, signal.priority_score)
        headline = "Account health deteriorating"
    elif signal.renewal_due_at is not None and signal.renewal_due_at <= now:
        queue = "RENEWAL_DUE"
        priority = max(70, signal.priority_score)
        headline = "Renewal review is due"
    elif renewal == "EXPAND" and signal.expansion_candidates:
        queue = "EXPANSION_READY"
        priority = max(60, signal.priority_score)
        headline = "Evidence supports expansion review"
    elif renewal == "RENEW":
        queue = "RENEWAL_READY"
        priority = max(50, signal.priority_score)
        headline = "Evidence supports renewal review"
    else:
        queue = "MONITOR"
        priority = min(49, max(0, signal.priority_score))
        headline = "No immediate operator action"

    if sla == "BREACH" and "Observed SLA breach" not in reasons:
        reasons.append("Observed SLA breach")
    if renewal == "CHURN_RISK" and "Renewal intelligence indicates churn risk" not in reasons:
        reasons.append("Renewal intelligence indicates churn risk")
    if signal.expansion_candidates and renewal == "EXPAND":
        reasons.append("Expansion candidates: " + ", ".join(signal.expansion_candidates))

    return OperatorQueueItem(
        contract_id=signal.contract_id,
        organization_name=signal.organization_name,
        queue=queue,
        priority=priority,
        headline=headline,
        reasons=tuple(dict.fromkeys(reasons)),
    )
