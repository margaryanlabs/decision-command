from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal

from .cross_asset_change_execution_gate import ChangeExecutionDecision

ProofTransition = Literal["KEEP_CURRENT_PROOF", "REVOKE_AND_REPROVE", "NO_CHANGE"]


@dataclass(frozen=True)
class PostChangeProofDecision:
    change_id: str
    transition: ProofTransition
    previous_proof_valid: bool
    new_snapshot_required: bool
    new_stress_proof_required: bool
    size_multiplier: Decimal
    reason: str


def decide_post_change_proof_transition(
    execution: ChangeExecutionDecision,
    *,
    invalidates_existing_proof: bool,
) -> PostChangeProofDecision:
    if execution.decision != "APPLY":
        return PostChangeProofDecision(
            execution.change_id,
            "NO_CHANGE",
            True,
            False,
            False,
            Decimal("0"),
            "architecture change has not been applied",
        )

    if invalidates_existing_proof:
        return PostChangeProofDecision(
            execution.change_id,
            "REVOKE_AND_REPROVE",
            False,
            True,
            True,
            Decimal("0"),
            "applied change altered proved architecture; previous resilience proof is revoked until a new immutable snapshot and stress proof pass",
        )

    return PostChangeProofDecision(
        execution.change_id,
        "KEEP_CURRENT_PROOF",
        True,
        False,
        False,
        Decimal("1"),
        "change preserved every proved architecture dimension",
    )
