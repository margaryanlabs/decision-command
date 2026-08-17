from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal, Sequence

State = Literal["ALIGNED", "PERSISTENT_CONFLICT", "STRUCTURAL_REGIME", "INSUFFICIENT", "CONTAMINATED"]
Action = Literal["ALLOW_BORROWING", "LOCAL_ONLY", "RECLASSIFY_REQUIRED", "HOLD", "BLOCK"]

@dataclass(frozen=True)
class ConflictObservation:
    observation_id: str
    window_id: str
    conflict_state: str
    max_gap: Decimal
    weighted_disagreement: Decimal
    provenance_hash: str

@dataclass(frozen=True)
class StructuralHeterogeneityDecision:
    state: State
    action: Action
    borrowing_allowed: bool
    conflict_fraction: Decimal
    independent_windows: int
    max_gap: Decimal
    reason: str


def assess_structural_heterogeneity(
    observations: Sequence[ConflictObservation],
    *,
    provenance_valid: bool = True,
    min_observations: int = 6,
    min_windows: int = 4,
    persistent_conflict_fraction: Decimal = Decimal("0.60"),
    structural_conflict_fraction: Decimal = Decimal("0.80"),
    structural_gap: Decimal = Decimal("0.35"),
) -> StructuralHeterogeneityDecision:
    if not provenance_valid:
        return _blocked("invalid conflict-history provenance")
    ids = [o.observation_id for o in observations]
    prov = [o.provenance_hash for o in observations]
    if len(ids) != len(set(ids)) or len(prov) != len(set(prov)) or any(not p for p in prov):
        return StructuralHeterogeneityDecision("CONTAMINATED", "BLOCK", False, Decimal("0"), 0, Decimal("0"), "duplicate/missing observation or provenance")
    if any(o.max_gap < 0 or o.max_gap > 1 or o.weighted_disagreement < 0 or o.weighted_disagreement > 1 for o in observations):
        return _blocked("invalid disagreement metrics")

    windows = len({o.window_id for o in observations})
    if len(observations) < min_observations or windows < min_windows:
        return StructuralHeterogeneityDecision("INSUFFICIENT", "HOLD", False, Decimal("0"), windows, max((o.max_gap for o in observations), default=Decimal("0")), "not enough independent conflict history")

    conflict_states = {"WATCH", "CONFLICT"}
    conflicts = [o for o in observations if o.conflict_state in conflict_states]
    frac = Decimal(len(conflicts)) / Decimal(len(observations))
    max_gap = max((o.max_gap for o in observations), default=Decimal("0"))

    if frac >= structural_conflict_fraction and max_gap >= structural_gap:
        return StructuralHeterogeneityDecision("STRUCTURAL_REGIME", "RECLASSIFY_REQUIRED", False, frac, windows, max_gap, "persistent high disagreement indicates a distinct structural regime; borrowing is disabled until reclassification")
    if frac >= persistent_conflict_fraction:
        return StructuralHeterogeneityDecision("PERSISTENT_CONFLICT", "LOCAL_ONLY", False, frac, windows, max_gap, "ancestry conflict persists across independent windows; use local evidence only")
    return StructuralHeterogeneityDecision("ALIGNED", "ALLOW_BORROWING", True, frac, windows, max_gap, "conflict history is not persistent enough to define a separate structural regime")


def _blocked(reason: str) -> StructuralHeterogeneityDecision:
    return StructuralHeterogeneityDecision("CONTAMINATED", "BLOCK", False, Decimal("0"), 0, Decimal("0"), reason)
