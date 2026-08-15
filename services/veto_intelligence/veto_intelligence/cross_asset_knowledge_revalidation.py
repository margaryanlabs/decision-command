from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal, Sequence

RecoveryState = Literal["BLOCKED", "ROOT_RECOVERING", "DEPENDENCY_RECOVERING", "PROBATION", "RESTORED"]


@dataclass(frozen=True)
class RevalidationEvidence:
    hypothesis_id: str
    fresh_samples: int
    independent_windows: int
    posterior_strength: Decimal
    holdout_pass: bool
    temporal_pass: bool
    provenance_valid: bool


@dataclass(frozen=True)
class RevalidationDecision:
    hypothesis_id: str
    state: RecoveryState
    allowance_multiplier: Decimal
    reason: str


def assess_revalidation(
    hypothesis_id: str,
    evidence: RevalidationEvidence,
    *,
    parent_restored: bool,
    is_root: bool,
    prior_relapses: int = 0,
) -> RevalidationDecision:
    if not evidence.provenance_valid:
        return RevalidationDecision(hypothesis_id, "BLOCKED", Decimal("0"), "invalid recovery provenance")

    min_samples = 48 + min(max(prior_relapses, 0), 3) * 16
    min_windows = 3 + min(max(prior_relapses, 0), 2)
    posterior_floor = Decimal("0.90") + Decimal("0.02") * min(max(prior_relapses, 0), 3)

    if evidence.fresh_samples < min_samples or evidence.independent_windows < min_windows:
        return RevalidationDecision(
            hypothesis_id,
            "ROOT_RECOVERING" if is_root else "DEPENDENCY_RECOVERING",
            Decimal("0"),
            "fresh recovery evidence is still too thin",
        )
    if evidence.posterior_strength < posterior_floor or not evidence.holdout_pass or not evidence.temporal_pass:
        return RevalidationDecision(
            hypothesis_id,
            "ROOT_RECOVERING" if is_root else "DEPENDENCY_RECOVERING",
            Decimal("0"),
            "posterior/holdout/temporal recovery criteria not met",
        )
    if not is_root and not parent_restored:
        return RevalidationDecision(hypothesis_id, "BLOCKED", Decimal("0"), "upstream prerequisite is not restored")

    # Recovery is staged. Passing revalidation only reaches probation first.
    return RevalidationDecision(hypothesis_id, "PROBATION", Decimal("0.10"), "revalidation passed; probation only")


def promote_revalidated_hypothesis(
    decision: RevalidationDecision,
    *,
    probation_samples: int,
    probation_windows: int,
    relapse_free: bool,
    posterior_strength: Decimal,
    holdout_pass: bool,
    temporal_pass: bool,
) -> RevalidationDecision:
    if decision.state != "PROBATION":
        return decision
    if not relapse_free:
        return RevalidationDecision(decision.hypothesis_id, "BLOCKED", Decimal("0"), "recovery relapsed during probation")
    if probation_samples < 80 or probation_windows < 4:
        return decision
    if posterior_strength < Decimal("0.95") or not holdout_pass or not temporal_pass:
        return decision
    return RevalidationDecision(decision.hypothesis_id, "RESTORED", Decimal("1"), "knowledge claim restored after independent probation")


def validate_recovery_order(decisions: Sequence[RevalidationDecision], dependency_order: Sequence[str]) -> bool:
    by_id = {d.hypothesis_id: d for d in decisions}
    for idx, hypothesis_id in enumerate(dependency_order):
        current = by_id.get(hypothesis_id)
        if current is None:
            return False
        if idx == 0:
            continue
        parent = by_id.get(dependency_order[idx - 1])
        if parent is None or parent.state != "RESTORED":
            if current.state in {"PROBATION", "RESTORED"}:
                return False
    return True
