from __future__ import annotations

from dataclasses import dataclass
from typing import Mapping


SLA_OBSERVABILITY_VERSION = "sla-observability-v1"


@dataclass(slots=True, frozen=True)
class SlaTargets:
    availability_pct: float
    decision_latency_p95_ms: float
    data_freshness_p95_seconds: float
    support_response_minutes: float


@dataclass(slots=True, frozen=True)
class SlaObserved:
    availability_pct: float | None
    decision_latency_p95_ms: float | None
    data_freshness_p95_seconds: float | None
    support_response_minutes: float | None
    entitlement_breach_count: int = 0


@dataclass(slots=True, frozen=True)
class SlaAssessment:
    state: str
    service_credit_eligible: bool
    renewal_risk: str
    breached_metrics: tuple[str, ...]
    warnings: tuple[str, ...]
    methodology_version: str = SLA_OBSERVABILITY_VERSION


def _metric_state(observed: float | None, target: float, *, lower_is_better: bool) -> str:
    if observed is None:
        return "UNKNOWN"
    if lower_is_better:
        if observed <= target:
            return "PASS"
        if observed <= target * 1.15:
            return "AT_RISK"
        return "BREACH"
    if observed >= target:
        return "PASS"
    if observed >= target * 0.995:
        return "AT_RISK"
    return "BREACH"


def assess_sla(targets: SlaTargets, observed: SlaObserved) -> SlaAssessment:
    metric_states: Mapping[str, str] = {
        "availability": _metric_state(observed.availability_pct, targets.availability_pct, lower_is_better=False),
        "decision_latency_p95": _metric_state(observed.decision_latency_p95_ms, targets.decision_latency_p95_ms, lower_is_better=True),
        "data_freshness_p95": _metric_state(observed.data_freshness_p95_seconds, targets.data_freshness_p95_seconds, lower_is_better=True),
        "support_response": _metric_state(observed.support_response_minutes, targets.support_response_minutes, lower_is_better=True),
    }
    breached = tuple(sorted(k for k,v in metric_states.items() if v == "BREACH"))
    at_risk = tuple(sorted(k for k,v in metric_states.items() if v == "AT_RISK"))
    unknown = tuple(sorted(k for k,v in metric_states.items() if v == "UNKNOWN"))
    warnings: list[str] = []
    if breached:
        warnings.append("SLA breach observed: " + ", ".join(breached))
    if at_risk:
        warnings.append("SLA metrics at risk: " + ", ".join(at_risk))
    if unknown:
        warnings.append("SLA evidence missing: " + ", ".join(unknown))
    if observed.entitlement_breach_count > 0:
        warnings.append(f"{observed.entitlement_breach_count} entitlement breach(es) observed")

    if breached or observed.entitlement_breach_count >= 3:
        state = "BREACH"
    elif at_risk or unknown or observed.entitlement_breach_count > 0:
        state = "AT_RISK"
    else:
        state = "HEALTHY"

    service_credit = bool(breached)
    renewal_risk = "HIGH" if state == "BREACH" else ("MEDIUM" if state == "AT_RISK" else "LOW")
    return SlaAssessment(
        state=state,
        service_credit_eligible=service_credit,
        renewal_risk=renewal_risk,
        breached_metrics=breached,
        warnings=tuple(warnings),
    )
