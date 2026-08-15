from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal, Sequence

ProofState = Literal["PASS", "WATCH", "FAIL", "INSUFFICIENT"]


@dataclass(frozen=True)
class StressOutcomeSnapshot:
    scenario_id: str
    scenario_type: str
    strategy_loss_fraction: Decimal
    risk_weight_loss_fraction: Decimal
    verdict: str
    independent_stress_set_id: str


@dataclass(frozen=True)
class ComparativeResilienceProof:
    state: ProofState
    matched_scenarios: tuple[str, ...]
    missing_scenarios: tuple[str, ...]
    mean_strategy_loss_reduction: Decimal
    mean_risk_weight_loss_reduction: Decimal
    worst_after_strategy_loss: Decimal
    worst_after_risk_weight_loss: Decimal
    concentration_shift_detected: bool
    reason: str


def _clamp01(value: Decimal) -> Decimal:
    return max(Decimal("0"), min(Decimal("1"), Decimal(value)))


def compare_resilience(
    before: Sequence[StressOutcomeSnapshot],
    after: Sequence[StressOutcomeSnapshot],
    *,
    min_strategy_improvement: Decimal = Decimal("0.10"),
    min_risk_improvement: Decimal = Decimal("0.15"),
    max_after_strategy_loss: Decimal = Decimal("0.35"),
    max_after_risk_loss: Decimal = Decimal("0.40"),
    concentration_shift_tolerance: Decimal = Decimal("0.10"),
) -> ComparativeResilienceProof:
    """Prove that a redesign improves resilience on the same independent stress set.

    The comparison is paired by scenario_id. Missing or mismatched stress-set provenance fails closed.
    A redesign also fails if average loss improves but the worst surviving scenario becomes materially
    more concentrated, preventing systemic risk from merely moving to another root/provider.
    """
    b = {x.scenario_id: x for x in before}
    a = {x.scenario_id: x for x in after}
    if len(b) != len(before) or len(a) != len(after):
        return ComparativeResilienceProof("FAIL", (), (), Decimal("0"), Decimal("0"), Decimal("1"), Decimal("1"), True, "duplicate scenario_id detected")

    missing = tuple(sorted(set(b) ^ set(a)))
    if missing:
        return ComparativeResilienceProof("INSUFFICIENT", tuple(sorted(set(b) & set(a))), missing, Decimal("0"), Decimal("0"), Decimal("1"), Decimal("1"), False, "before/after stress sets are not paired")

    if not b:
        return ComparativeResilienceProof("INSUFFICIENT", (), (), Decimal("0"), Decimal("0"), Decimal("1"), Decimal("1"), False, "no stress scenarios")

    matched = tuple(sorted(b))
    for sid in matched:
        if b[sid].scenario_type != a[sid].scenario_type:
            return ComparativeResilienceProof("FAIL", matched, (), Decimal("0"), Decimal("0"), Decimal("1"), Decimal("1"), True, f"scenario type changed for {sid}")
        if not b[sid].independent_stress_set_id or b[sid].independent_stress_set_id != a[sid].independent_stress_set_id:
            return ComparativeResilienceProof("FAIL", matched, (), Decimal("0"), Decimal("0"), Decimal("1"), Decimal("1"), True, f"stress-set provenance mismatch for {sid}")

    strategy_reductions = [
        _clamp01(b[s].strategy_loss_fraction) - _clamp01(a[s].strategy_loss_fraction) for s in matched
    ]
    risk_reductions = [
        _clamp01(b[s].risk_weight_loss_fraction) - _clamp01(a[s].risk_weight_loss_fraction) for s in matched
    ]
    mean_strategy = sum(strategy_reductions, Decimal("0")) / Decimal(len(matched))
    mean_risk = sum(risk_reductions, Decimal("0")) / Decimal(len(matched))
    worst_before_risk = max(_clamp01(b[s].risk_weight_loss_fraction) for s in matched)
    worst_after_strategy = max(_clamp01(a[s].strategy_loss_fraction) for s in matched)
    worst_after_risk = max(_clamp01(a[s].risk_weight_loss_fraction) for s in matched)

    concentration_shift = worst_after_risk > worst_before_risk + Decimal(concentration_shift_tolerance)
    any_systemic = any(a[s].verdict == "SYSTEMIC_FAILURE" for s in matched)

    if concentration_shift:
        return ComparativeResilienceProof("FAIL", matched, (), mean_strategy, mean_risk, worst_after_strategy, worst_after_risk, True, "redesign shifted concentration into a worse stress scenario")
    if any_systemic or worst_after_strategy >= Decimal(max_after_strategy_loss) or worst_after_risk >= Decimal(max_after_risk_loss):
        return ComparativeResilienceProof("FAIL", matched, (), mean_strategy, mean_risk, worst_after_strategy, worst_after_risk, False, "post-redesign architecture still exceeds systemic loss thresholds")
    if mean_strategy >= Decimal(min_strategy_improvement) and mean_risk >= Decimal(min_risk_improvement):
        return ComparativeResilienceProof("PASS", matched, (), mean_strategy, mean_risk, worst_after_strategy, worst_after_risk, False, "paired independent stress set proves material resilience improvement")
    if mean_strategy > 0 and mean_risk > 0:
        return ComparativeResilienceProof("WATCH", matched, (), mean_strategy, mean_risk, worst_after_strategy, worst_after_risk, False, "improvement exists but is below material proof threshold")
    return ComparativeResilienceProof("FAIL", matched, (), mean_strategy, mean_risk, worst_after_strategy, worst_after_risk, False, "redesign did not improve both strategy and risk-weight resilience")


@dataclass(frozen=True)
class ComparativeAdmission:
    action: Literal["ALLOW_REVALIDATION", "RESEARCH_ONLY", "BLOCK"]
    size_multiplier: Decimal
    reason: str


def comparative_resilience_admission(
    proof: ComparativeResilienceProof,
    *,
    upstream_cap: Decimal,
) -> ComparativeAdmission:
    """Comparative proof never grants live capital; PASS only permits the next revalidation stage."""
    cap = _clamp01(Decimal(upstream_cap))
    if proof.state == "PASS":
        return ComparativeAdmission("ALLOW_REVALIDATION", Decimal("0"), "comparative resilience proof passed; proceed to staged revalidation with zero direct capital")
    if proof.state == "WATCH":
        return ComparativeAdmission("RESEARCH_ONLY", min(cap, Decimal("0.01")), "resilience improvement is promising but not material; collect more independent stress evidence")
    return ComparativeAdmission("BLOCK", Decimal("0"), f"comparative resilience proof {proof.state.lower()}")
