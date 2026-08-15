from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal

from .context_drift_detector import DriftAssessment

QuarantineAction = Literal["ALLOW", "REDUCE", "QUARANTINE"]


@dataclass(frozen=True)
class PolicyQuarantineDecision:
    action: QuarantineAction
    allocation_cap: Decimal
    reason: str


def evaluate_policy_quarantine(
    drift: DriftAssessment,
    *,
    fresh_shadow_observations: int,
    min_recovery_observations: int = 100,
) -> PolicyQuarantineDecision:
    if drift.state == "OOD":
        return PolicyQuarantineDecision("QUARANTINE", Decimal("0"), "policy context is OOD; remove policy from arbitration until new shadow evidence exists")
    if drift.state == "WATCH":
        return PolicyQuarantineDecision("REDUCE", Decimal("0.10"), "context drift is elevated; allow bounded SHADOW exploration only")
    if fresh_shadow_observations < min_recovery_observations:
        return PolicyQuarantineDecision("REDUCE", Decimal("0.25"), "context normalized but recovery sample is still small")
    return PolicyQuarantineDecision("ALLOW", Decimal("1"), "context is in-distribution with sufficient fresh recovery evidence")
