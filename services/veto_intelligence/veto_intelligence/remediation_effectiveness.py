from __future__ import annotations

from dataclasses import dataclass


METHODOLOGY_VERSION = "remediation-effectiveness-v1"


@dataclass(slots=True, frozen=True)
class EffectivenessInputs:
    playbook_id: str | None
    baseline_health_state: str | None
    post_health_state: str | None
    baseline_sla_state: str | None
    post_sla_state: str | None
    baseline_renewal_state: str | None
    post_renewal_state: str | None
    baseline_positive_net_edge_rate: float | None
    post_positive_net_edge_rate: float | None
    hours_since_resolution: float


@dataclass(slots=True, frozen=True)
class EffectivenessAssessment:
    status: str
    improved_dimensions: tuple[str, ...]
    regressed_dimensions: tuple[str, ...]
    effectiveness_score: float | None
    recovery_hours: float | None
    evidence_complete: bool
    methodology_version: str = METHODOLOGY_VERSION


_HEALTH = {"CRITICAL": 0, "AT_RISK": 1, "WATCH": 2, "HEALTHY": 3}
_SLA = {"BREACH": 0, "AT_RISK": 1, "HEALTHY": 2}
_RENEWAL = {"CHURN_RISK": 0, "HOLD": 1, "RENEW": 2, "EXPAND": 3}


def _compare(name: str, before: str | None, after: str | None, rank: dict[str, int], improved: list[str], regressed: list[str]) -> bool:
    if before not in rank or after not in rank:
        return False
    if rank[after] > rank[before]:
        improved.append(name)
    elif rank[after] < rank[before]:
        regressed.append(name)
    return True


def assess_remediation_effectiveness(inputs: EffectivenessInputs) -> EffectivenessAssessment:
    improved: list[str] = []
    regressed: list[str] = []
    observed = 0
    observed += int(_compare("HEALTH", inputs.baseline_health_state, inputs.post_health_state, _HEALTH, improved, regressed))
    observed += int(_compare("SLA", inputs.baseline_sla_state, inputs.post_sla_state, _SLA, improved, regressed))
    observed += int(_compare("RENEWAL", inputs.baseline_renewal_state, inputs.post_renewal_state, _RENEWAL, improved, regressed))

    if inputs.baseline_positive_net_edge_rate is not None and inputs.post_positive_net_edge_rate is not None:
        observed += 1
        delta = inputs.post_positive_net_edge_rate - inputs.baseline_positive_net_edge_rate
        if delta >= 0.05:
            improved.append("VALUE_EVIDENCE")
        elif delta <= -0.05:
            regressed.append("VALUE_EVIDENCE")

    if observed < 2 or inputs.hours_since_resolution < 24:
        return EffectivenessAssessment("PENDING_EVIDENCE", tuple(improved), tuple(regressed), None, None, False)

    score = 50.0
    score += 15.0 * len(improved)
    score -= 20.0 * len(regressed)
    score = max(0.0, min(100.0, score))

    if regressed:
        status = "REGRESSED"
    elif len(improved) >= 2:
        status = "EFFECTIVE"
    elif len(improved) == 1:
        status = "PARTIALLY_EFFECTIVE"
    else:
        status = "NO_CLEAR_EFFECT"

    return EffectivenessAssessment(
        status=status,
        improved_dimensions=tuple(improved),
        regressed_dimensions=tuple(regressed),
        effectiveness_score=round(score, 2),
        recovery_hours=round(inputs.hours_since_resolution, 2) if status in {"EFFECTIVE", "PARTIALLY_EFFECTIVE"} else None,
        evidence_complete=True,
    )
