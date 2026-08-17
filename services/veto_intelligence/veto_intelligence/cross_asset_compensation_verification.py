from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal, Sequence

VerificationState = Literal["RECOVERED", "PENDING", "HOLD", "BLOCKED"]
ActionKind = Literal["CANCEL", "REDUCE_ONLY", "KEEP"]
AckState = Literal["CONFIRMED", "PENDING", "FAILED", "UNKNOWN"]

@dataclass(frozen=True)
class CompensationActionStatus:
    action_id: str
    kind: ActionKind
    venue: str
    requested_notional: Decimal
    filled_notional: Decimal
    ack_state: AckState
    provenance_hash: str

@dataclass(frozen=True)
class CompensationVerification:
    state: VerificationState
    target_exposure: Decimal
    actual_exposure: Decimal
    unresolved_action_ids: tuple[str, ...]
    orphan_order_ids: tuple[str, ...]
    reason: str


def verify_compensation_execution(
    *,
    target_exposure: Decimal,
    actual_exposure: Decimal,
    actions: Sequence[CompensationActionStatus],
    orphan_order_ids: Sequence[str],
    account_position_provenance_valid: bool = True,
    tolerance_fraction: Decimal = Decimal("0.0025"),
) -> CompensationVerification:
    if target_exposure < 0 or actual_exposure < 0:
        raise ValueError("exposures must be non-negative")
    if not account_position_provenance_valid:
        return CompensationVerification("BLOCKED", target_exposure, actual_exposure, tuple(), tuple(orphan_order_ids), "account-position provenance is invalid")

    action_ids = [a.action_id for a in actions]
    prov = [a.provenance_hash for a in actions]
    if len(action_ids) != len(set(action_ids)) or len(prov) != len(set(prov)) or any(not p for p in prov):
        return CompensationVerification("BLOCKED", target_exposure, actual_exposure, tuple(action_ids), tuple(orphan_order_ids), "duplicate/missing action or provenance")

    unresolved: list[str] = []
    for action in actions:
        if action.requested_notional < 0 or action.filled_notional < 0 or action.filled_notional > action.requested_notional:
            return CompensationVerification("BLOCKED", target_exposure, actual_exposure, (action.action_id,), tuple(orphan_order_ids), "invalid compensation accounting")
        if action.kind == "CANCEL":
            if action.ack_state != "CONFIRMED":
                unresolved.append(action.action_id)
        elif action.kind == "REDUCE_ONLY":
            if action.ack_state != "CONFIRMED" or action.filled_notional < action.requested_notional:
                unresolved.append(action.action_id)
        elif action.kind == "KEEP":
            if action.ack_state in ("FAILED", "UNKNOWN"):
                unresolved.append(action.action_id)

    if orphan_order_ids:
        return CompensationVerification("HOLD", target_exposure, actual_exposure, tuple(unresolved), tuple(orphan_order_ids), "orphan orders remain after compensation")
    if unresolved:
        return CompensationVerification("PENDING", target_exposure, actual_exposure, tuple(unresolved), tuple(), "compensation actions are not fully venue-confirmed")

    tolerance = target_exposure * tolerance_fraction
    if actual_exposure > target_exposure + tolerance:
        return CompensationVerification("HOLD", target_exposure, actual_exposure, tuple(), tuple(), "actual exposure remains above target after compensation")

    return CompensationVerification("RECOVERED", target_exposure, actual_exposure, tuple(), tuple(), "all compensation actions are confirmed and exposure is within target")
