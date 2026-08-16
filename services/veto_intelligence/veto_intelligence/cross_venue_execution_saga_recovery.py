from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal, Sequence

SagaState = Literal["RESUME", "HOLD", "EMERGENCY_DERISK", "BLOCKED"]
VenueTruth = Literal["OPEN", "FILLED", "CANCELLED", "UNKNOWN"]


@dataclass(frozen=True)
class DurableReservation:
    reservation_id: str
    venue: str
    reserved_notional: Decimal
    durable_filled_notional: Decimal
    provenance_hash: str


@dataclass(frozen=True)
class VenueReconciliation:
    reservation_id: str
    venue: str
    truth: VenueTruth
    venue_filled_notional: Decimal
    open_remaining_notional: Decimal
    provenance_hash: str


@dataclass(frozen=True)
class ExecutionSagaRecoveryDecision:
    state: SagaState
    reconciled_executed_notional: Decimal
    active_reserved_notional: Decimal
    available_notional: Decimal
    overfill_notional: Decimal
    unresolved_reservations: tuple[str, ...]
    reason: str


def recover_execution_saga(
    *,
    target_notional: Decimal,
    durable_reservations: Sequence[DurableReservation],
    reconciliations: Sequence[VenueReconciliation],
    account_position_notional: Decimal,
    provenance_valid: bool = True,
    emergency_overfill_fraction: Decimal = Decimal("0.02"),
) -> ExecutionSagaRecoveryDecision:
    """Recover a multi-venue execution group after worker/process crash.

    Restart is fail-closed: durable state is reconciled against venue truth before any
    new slice can resume. Unknown venue truth causes HOLD. Material overfill relative
    to the execution target triggers emergency de-risk instead of continued routing.
    """
    if target_notional <= 0:
        raise ValueError("target_notional must be positive")
    if account_position_notional < 0:
        raise ValueError("account_position_notional must be non-negative")
    if not provenance_valid:
        return _blocked("global recovery provenance is invalid")

    ids = [r.reservation_id for r in durable_reservations]
    if len(ids) != len(set(ids)):
        return _blocked("duplicate durable reservation ids")
    rec_ids = [r.reservation_id for r in reconciliations]
    if len(rec_ids) != len(set(rec_ids)):
        return _blocked("duplicate reconciliation ids")
    provs = [r.provenance_hash for r in durable_reservations] + [r.provenance_hash for r in reconciliations]
    if any(not p for p in provs) or len(provs) != len(set(provs)):
        return _blocked("missing or reused recovery provenance")

    by_id = {r.reservation_id: r for r in reconciliations}
    reconciled_executed = Decimal("0")
    active_reserved = Decimal("0")
    unresolved: list[str] = []

    for d in durable_reservations:
        if d.reserved_notional < 0 or d.durable_filled_notional < 0 or d.durable_filled_notional > d.reserved_notional:
            return _blocked(f"invalid durable accounting for {d.reservation_id}")
        rec = by_id.get(d.reservation_id)
        if rec is None or rec.venue != d.venue:
            unresolved.append(d.reservation_id)
            active_reserved += d.reserved_notional - d.durable_filled_notional
            reconciled_executed += d.durable_filled_notional
            continue
        if rec.venue_filled_notional < 0 or rec.open_remaining_notional < 0:
            return _blocked(f"invalid venue reconciliation for {d.reservation_id}")
        if rec.venue_filled_notional > d.reserved_notional:
            return _blocked(f"venue fill exceeds reservation for {d.reservation_id}")
        reconciled_executed += rec.venue_filled_notional
        if rec.truth == "OPEN":
            if rec.venue_filled_notional + rec.open_remaining_notional > d.reserved_notional:
                return _blocked(f"open venue accounting exceeds reservation for {d.reservation_id}")
            active_reserved += rec.open_remaining_notional
        elif rec.truth == "FILLED":
            if rec.open_remaining_notional != 0:
                return _blocked(f"filled reservation still has open remaining notional for {d.reservation_id}")
        elif rec.truth == "CANCELLED":
            if rec.open_remaining_notional != 0:
                return _blocked(f"cancelled reservation still has open remaining notional for {d.reservation_id}")
        else:
            unresolved.append(d.reservation_id)
            active_reserved += max(Decimal("0"), d.reserved_notional - rec.venue_filled_notional)

    # Account position is an independent safety truth. If it exceeds reconciled fills,
    # use the larger number so a missed fill can never create phantom available budget.
    effective_executed = max(reconciled_executed, account_position_notional)
    overfill = max(Decimal("0"), effective_executed - target_notional)
    available = max(Decimal("0"), target_notional - effective_executed - active_reserved)

    if overfill > target_notional * emergency_overfill_fraction:
        return ExecutionSagaRecoveryDecision(
            "EMERGENCY_DERISK", effective_executed, active_reserved, Decimal("0"), overfill,
            tuple(sorted(unresolved)), "recovered exposure materially exceeds target; emergency de-risk required",
        )
    if unresolved:
        return ExecutionSagaRecoveryDecision(
            "HOLD", effective_executed, active_reserved, Decimal("0"), overfill,
            tuple(sorted(unresolved)), "one or more reservations remain unresolved after restart reconciliation",
        )
    if effective_executed + active_reserved > target_notional:
        return ExecutionSagaRecoveryDecision(
            "HOLD", effective_executed, active_reserved, Decimal("0"), overfill,
            (), "recovered executed plus reserved exposure exceeds target budget",
        )
    return ExecutionSagaRecoveryDecision(
        "RESUME", effective_executed, active_reserved, available, overfill, (),
        "all durable reservations reconcile cleanly against venue/account truth",
    )


def _blocked(reason: str) -> ExecutionSagaRecoveryDecision:
    return ExecutionSagaRecoveryDecision("BLOCKED", Decimal("0"), Decimal("0"), Decimal("0"), Decimal("0"), (), reason)
