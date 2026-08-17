from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal, Sequence

BorrowState = Literal["LOCAL_ONLY", "PRIOR_ONLY", "BORROWED_RESTRICTED", "LOCAL_PROBATION", "CONTAMINATED"]

@dataclass(frozen=True)
class ContextEvidence:
    context_key: str
    group_id: str
    adverse: bool
    provenance_hash: str

@dataclass(frozen=True)
class HierarchicalLearningDecision:
    state: BorrowState
    local_count: int
    parent_count: int
    borrowed_weight: Decimal
    blended_adverse_rate: Decimal
    participation_multiplier: Decimal
    reason: str


def assess_hierarchical_learning(
    *,
    local_context_key: str,
    parent_context_key: str,
    local: Sequence[ContextEvidence],
    parent: Sequence[ContextEvidence],
    max_borrow_weight: Decimal = Decimal("0.25"),
    min_parent_count: int = 12,
    min_local_for_probation: int = 3,
    min_local_for_stable_eval: int = 8,
) -> HierarchicalLearningDecision:
    if local_context_key == parent_context_key:
        return _contaminated("local and parent context must be distinct")
    if max_borrow_weight < 0 or max_borrow_weight > Decimal("0.50"):
        raise ValueError("max_borrow_weight must be within [0, 0.50]")

    all_items = list(local) + list(parent)
    ids = [x.group_id for x in all_items]
    prov = [x.provenance_hash for x in all_items]
    if len(ids) != len(set(ids)) or len(prov) != len(set(prov)) or any(not p for p in prov):
        return _contaminated("duplicate group/provenance evidence")
    if any(x.context_key != local_context_key for x in local):
        return _contaminated("local evidence leaked across context boundary")
    if any(x.context_key != parent_context_key for x in parent):
        return _contaminated("parent evidence leaked across context boundary")

    local_count = len(local)
    parent_count = len(parent)
    if parent_count < min_parent_count:
        if local_count == 0:
            return HierarchicalLearningDecision("LOCAL_ONLY", 0, parent_count, Decimal("0"), Decimal("1"), Decimal("0"), "parent evidence is too thin to seed a conservative prior")
        local_rate = _rate(local)
        return HierarchicalLearningDecision("LOCAL_ONLY", local_count, parent_count, Decimal("0"), local_rate, _multiplier(local_rate, local_count >= min_local_for_stable_eval), "use local evidence only")

    parent_rate = _rate(parent)
    if local_count == 0:
        return HierarchicalLearningDecision("PRIOR_ONLY", 0, parent_count, min(max_borrow_weight, Decimal("0.10")), parent_rate, Decimal("0"), "parent context may seed a prior but cannot authorize execution without local evidence")

    # Borrowing shrinks as local evidence grows. It never exceeds max_borrow_weight.
    shrink = Decimal(min_local_for_stable_eval) / Decimal(max(min_local_for_stable_eval, local_count))
    borrow = min(max_borrow_weight, max_borrow_weight * shrink)
    local_rate = _rate(local)
    blended = local_rate * (Decimal("1") - borrow) + parent_rate * borrow

    if local_count < min_local_for_probation:
        return HierarchicalLearningDecision("BORROWED_RESTRICTED", local_count, parent_count, borrow, blended, Decimal("0"), "too little local evidence; borrowed prior cannot enable execution")
    if local_count < min_local_for_stable_eval:
        return HierarchicalLearningDecision("LOCAL_PROBATION", local_count, parent_count, borrow, blended, min(Decimal("0.50"), _multiplier(blended, False)), "local evidence exists but remains in probation; parent prior is heavily haircutted")

    # With adequate local evidence, the prior is only a small stabilizer and cannot improve beyond local-safe multiplier.
    local_mult = _multiplier(local_rate, True)
    blended_mult = _multiplier(blended, True)
    return HierarchicalLearningDecision("LOCAL_PROBATION", local_count, parent_count, borrow, blended, min(local_mult, blended_mult), "adequate local evidence dominates; borrowed parent prior can only preserve or tighten policy")


def _rate(items: Sequence[ContextEvidence]) -> Decimal:
    if not items:
        return Decimal("1")
    bad = sum(1 for x in items if x.adverse)
    return Decimal(bad) / Decimal(len(items))


def _multiplier(rate: Decimal, mature: bool) -> Decimal:
    if rate >= Decimal("0.60"):
        return Decimal("0.50")
    if rate >= Decimal("0.30"):
        return Decimal("0.75")
    return Decimal("1.00") if mature else Decimal("0.75")


def _contaminated(reason: str) -> HierarchicalLearningDecision:
    return HierarchicalLearningDecision("CONTAMINATED", 0, 0, Decimal("0"), Decimal("1"), Decimal("0"), reason)
