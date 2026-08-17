from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal, Sequence

ConflictState = Literal["ALIGNED", "WATCH", "CONFLICT", "CONTAMINATED", "INSUFFICIENT"]


@dataclass(frozen=True)
class EvidenceLevel:
    level: str
    adverse_rate: Decimal
    confidence: Decimal
    provenance_hash: str


@dataclass(frozen=True)
class AncestryConflictDecision:
    state: ConflictState
    max_pairwise_gap: Decimal
    weighted_disagreement: Decimal
    confidence_multiplier: Decimal
    borrowing_allowed: bool
    reason: str


def assess_ancestry_conflict(
    levels: Sequence[EvidenceLevel],
    *,
    provenance_valid: bool = True,
    watch_gap: Decimal = Decimal("0.20"),
    conflict_gap: Decimal = Decimal("0.35"),
) -> AncestryConflictDecision:
    if not provenance_valid:
        return _contaminated("ancestry provenance invalid")
    if len(levels) < 2:
        return AncestryConflictDecision("INSUFFICIENT", Decimal("0"), Decimal("0"), Decimal("0.5"), False, "need at least two ancestry levels")
    hashes = [x.provenance_hash for x in levels]
    names = [x.level for x in levels]
    if len(hashes) != len(set(hashes)) or any(not h for h in hashes) or len(names) != len(set(names)):
        return _contaminated("duplicate/missing ancestry provenance or duplicate level")
    for x in levels:
        if x.adverse_rate < 0 or x.adverse_rate > 1 or x.confidence < 0 or x.confidence > 1:
            return _contaminated("invalid adverse-rate/confidence bounds")

    max_gap = Decimal("0")
    weighted_sum = Decimal("0")
    weight_total = Decimal("0")
    for i in range(len(levels)):
        for j in range(i + 1, len(levels)):
            a, b = levels[i], levels[j]
            gap = abs(a.adverse_rate - b.adverse_rate)
            max_gap = max(max_gap, gap)
            weight = max(Decimal("0.01"), min(a.confidence, b.confidence))
            weighted_sum += gap * weight
            weight_total += weight
    disagreement = weighted_sum / weight_total if weight_total else Decimal("0")

    if max_gap >= conflict_gap or disagreement >= conflict_gap * Decimal("0.8"):
        return AncestryConflictDecision("CONFLICT", max_gap, disagreement, Decimal("0.35"), False, "material contradiction across ancestry levels; disable borrowing")
    if max_gap >= watch_gap or disagreement >= watch_gap * Decimal("0.8"):
        return AncestryConflictDecision("WATCH", max_gap, disagreement, Decimal("0.65"), False, "ancestry disagreement is elevated; use local evidence only")
    return AncestryConflictDecision("ALIGNED", max_gap, disagreement, Decimal("1"), True, "ancestry levels are sufficiently aligned")


def _contaminated(reason: str) -> AncestryConflictDecision:
    return AncestryConflictDecision("CONTAMINATED", Decimal("0"), Decimal("0"), Decimal("0"), False, reason)
