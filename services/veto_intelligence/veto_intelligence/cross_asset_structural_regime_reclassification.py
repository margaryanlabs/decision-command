from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal, Sequence

ReclassificationState = Literal[
    "NEW_IDENTITY",
    "LOCAL_REBUILD",
    "COMPATIBILITY_PROBATION",
    "BORROWING_RESTORED",
    "BLOCKED",
    "CONTAMINATED",
]

@dataclass(frozen=True)
class ReclassificationObservation:
    observation_id: str
    context_identity: str
    independent_window: str
    local_adverse_rate: Decimal
    parent_adverse_rate: Decimal
    provenance_hash: str

@dataclass(frozen=True)
class StructuralRegimeReclassificationDecision:
    state: ReclassificationState
    borrowing_allowed: bool
    execution_multiplier: Decimal
    fresh_local_observations: int
    independent_windows: int
    max_local_parent_gap: Decimal
    compatibility_score: Decimal
    reason: str


def assess_structural_regime_reclassification(
    observations: Sequence[ReclassificationObservation],
    *,
    proposed_context_identity: str,
    old_context_identity: str,
    reclassification_provenance_valid: bool,
    min_local_rebuild_observations: int = 8,
    min_local_rebuild_windows: int = 4,
    min_compatibility_observations: int = 20,
    min_compatibility_windows: int = 6,
    max_compatibility_gap: Decimal = Decimal("0.15"),
) -> StructuralRegimeReclassificationDecision:
    if not reclassification_provenance_valid:
        return _blocked("reclassification provenance is invalid")
    if not proposed_context_identity or proposed_context_identity == old_context_identity:
        return _blocked("structural regime requires a new context identity")

    ids = [o.observation_id for o in observations]
    prov = [o.provenance_hash for o in observations]
    if len(ids) != len(set(ids)) or len(prov) != len(set(prov)) or any(not p for p in prov):
        return StructuralRegimeReclassificationDecision(
            "CONTAMINATED", False, Decimal("0"), len(observations), 0,
            Decimal("1"), Decimal("0"), "duplicate/missing observation or provenance",
        )
    if any(o.context_identity != proposed_context_identity for o in observations):
        return _blocked("fresh evidence must belong only to the new context identity")
    if any(o.local_adverse_rate < 0 or o.local_adverse_rate > 1 or o.parent_adverse_rate < 0 or o.parent_adverse_rate > 1 for o in observations):
        return _blocked("invalid adverse-rate evidence")

    windows = len({o.independent_window for o in observations})
    if not observations:
        return StructuralRegimeReclassificationDecision(
            "NEW_IDENTITY", False, Decimal("0"), 0, 0,
            Decimal("1"), Decimal("0"), "new structural regime identity created; evidence lineage restarts from zero",
        )

    gaps = [abs(o.local_adverse_rate - o.parent_adverse_rate) for o in observations]
    max_gap = max(gaps)
    compatibility = max(Decimal("0"), Decimal("1") - (sum(gaps, Decimal("0")) / Decimal(len(gaps))))

    if len(observations) < min_local_rebuild_observations or windows < min_local_rebuild_windows:
        return StructuralRegimeReclassificationDecision(
            "LOCAL_REBUILD", False, Decimal("0"), len(observations), windows,
            max_gap, compatibility, "new regime is rebuilding local evidence; ancestry borrowing remains disabled",
        )

    if len(observations) < min_compatibility_observations or windows < min_compatibility_windows:
        return StructuralRegimeReclassificationDecision(
            "COMPATIBILITY_PROBATION", False, Decimal("0.25"), len(observations), windows,
            max_gap, compatibility, "local evidence exists, but parent compatibility has not been independently proven",
        )

    if max_gap > max_compatibility_gap:
        return StructuralRegimeReclassificationDecision(
            "COMPATIBILITY_PROBATION", False, Decimal("0.25"), len(observations), windows,
            max_gap, compatibility, "new regime remains structurally distinct from parent; borrowing stays disabled",
        )

    return StructuralRegimeReclassificationDecision(
        "BORROWING_RESTORED", True, Decimal("0.50"), len(observations), windows,
        max_gap, compatibility, "fresh local lineage and multi-window compatibility proof permit bounded borrowing restoration",
    )


def _blocked(reason: str) -> StructuralRegimeReclassificationDecision:
    return StructuralRegimeReclassificationDecision(
        "BLOCKED", False, Decimal("0"), 0, 0, Decimal("1"), Decimal("0"), reason,
    )
