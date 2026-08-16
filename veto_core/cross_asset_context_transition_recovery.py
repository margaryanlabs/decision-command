from __future__ import annotations

from dataclasses import dataclass
from enum import Enum
from typing import Iterable

from veto_core.cross_asset_context_transition_guard import TransitionState


class TransitionRecoveryState(str, Enum):
    BLOCKED = "BLOCKED"
    STABILIZING = "STABILIZING"
    READY = "READY"


@dataclass(frozen=True)
class TransitionWindow:
    window_id: str
    state: TransitionState
    top_context: str | None
    top_probability: float
    probability_gap: float
    provenance_hash: str


@dataclass(frozen=True)
class TransitionRecoveryDecision:
    state: TransitionRecoveryState
    stable_windows: int
    required_stable_windows: int
    target_context: str | None
    allow_risk_restore: bool
    reason: str


def assess_transition_recovery(
    windows: Iterable[TransitionWindow],
    *,
    required_stable_windows: int = 3,
    probability_floor: float = 0.75,
    gap_floor: float = 0.20,
) -> TransitionRecoveryDecision:
    rows = list(windows)
    if required_stable_windows < 1:
        raise ValueError("required_stable_windows must be positive")

    if not rows:
        return TransitionRecoveryDecision(
            TransitionRecoveryState.BLOCKED, 0, required_stable_windows, None, False, "no recovery windows"
        )

    ids = [row.window_id for row in rows]
    hashes = [row.provenance_hash for row in rows]
    if len(set(ids)) != len(ids) or len(set(hashes)) != len(hashes) or any(not h for h in hashes):
        return TransitionRecoveryDecision(
            TransitionRecoveryState.BLOCKED,
            0,
            required_stable_windows,
            None,
            False,
            "duplicate or missing recovery provenance",
        )

    tail = rows[-required_stable_windows:]
    target = tail[-1].top_context
    stable = [
        row
        for row in tail
        if row.state == TransitionState.STABLE
        and row.top_context == target
        and row.top_probability >= probability_floor
        and row.probability_gap >= gap_floor
    ]

    if len(stable) < required_stable_windows:
        return TransitionRecoveryDecision(
            TransitionRecoveryState.STABILIZING,
            len(stable),
            required_stable_windows,
            target,
            False,
            "context has not remained decisively stable for enough independent windows",
        )

    return TransitionRecoveryDecision(
        TransitionRecoveryState.READY,
        len(stable),
        required_stable_windows,
        target,
        True,
        "context transition stabilized; routing may re-enter normal context policy governance",
    )
