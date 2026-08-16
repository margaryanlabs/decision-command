from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone
from decimal import Decimal
from typing import Literal, Sequence

ReservationState = Literal["OPEN", "FILLED", "RELEASED", "UNKNOWN"]
RecoveryState = Literal["ACTIVE", "RECONCILE_REQUIRED", "RECOVERED", "HOLD", "BLOCKED"]
VenueResolution = Literal["CONFIRMED_FILLED", "CONFIRMED_CANCELLED", "CONFIRMED_OPEN", "UNKNOWN"]


@dataclass(frozen=True)
class ReservationRecoveryRecord:
    reservation_id: str
    venue: str
    reserved_notional: Decimal
    filled_notional: Decimal
    state: ReservationState
    created_at: datetime
    provenance_hash: str
    venue_resolution: VenueResolution | None = None


@dataclass(frozen=True)
class ReservationRecoveryDecision:
    state: RecoveryState
    active_reserved_notional: Decimal
    released_notional: Decimal
    confirmed_filled_notional: Decimal
    unresolved_reservations: tuple[str, ...]
    reason: str


def assess_reservation_recovery(
    records: Sequence[ReservationRecoveryRecord],
    *,
    now: datetime | None = None,
    ttl_seconds: int = 30,
    reconciliation_provenance_valid: bool = True,
) -> ReservationRecoveryDecision:
    if ttl_seconds <= 0:
        raise ValueError("ttl_seconds must be positive")
    now = now or datetime.now(timezone.utc)
    if now.tzinfo is None:
        raise ValueError("now must be timezone-aware")
    if not reconciliation_provenance_valid:
        return _block("reconciliation provenance is invalid")

    ids = [r.reservation_id for r in records]
    prov = [r.provenance_hash for r in records]
    if len(ids) != len(set(ids)) or len(prov) != len(set(prov)) or any(not p for p in prov):
        return _block("duplicate reservation/provenance or missing provenance")

    active = Decimal("0")
    released = Decimal("0")
    filled = Decimal("0")
    unresolved: list[str] = []
    needs_reconcile = False

    for r in records:
        if r.reserved_notional < 0 or r.filled_notional < 0 or r.filled_notional > r.reserved_notional:
            return _block(f"invalid reservation accounting for {r.reservation_id}")
        if r.created_at.tzinfo is None:
            return _block(f"reservation timestamp is not timezone-aware: {r.reservation_id}")
        age = (now - r.created_at).total_seconds()
        if age < 0:
            return _block(f"reservation timestamp is in the future: {r.reservation_id}")

        remaining = r.reserved_notional - r.filled_notional
        filled += r.filled_notional

        if r.state == "FILLED":
            if remaining != 0:
                return _block(f"FILLED reservation has remaining notional: {r.reservation_id}")
            continue
        if r.state == "RELEASED":
            released += remaining
            continue

        expired = age >= ttl_seconds
        if not expired and r.state == "OPEN":
            active += remaining
            continue

        # Expired or UNKNOWN reservations never auto-release. Venue truth is mandatory.
        needs_reconcile = True
        resolution = r.venue_resolution
        if resolution == "CONFIRMED_FILLED":
            filled += remaining
        elif resolution == "CONFIRMED_CANCELLED":
            released += remaining
        elif resolution == "CONFIRMED_OPEN":
            active += remaining
            unresolved.append(r.reservation_id)
        else:
            active += remaining
            unresolved.append(r.reservation_id)

    if unresolved:
        return ReservationRecoveryDecision(
            "HOLD", active, released, filled, tuple(unresolved),
            "expired/unknown reservations remain unresolved after reconciliation; keep execution budget reserved",
        )
    if needs_reconcile:
        return ReservationRecoveryDecision(
            "RECOVERED", active, released, filled, (),
            "all expired/unknown reservations were resolved against venue truth",
        )
    return ReservationRecoveryDecision(
        "ACTIVE", active, released, filled, (),
        "all reservations are within TTL or already terminal",
    )


def _block(reason: str) -> ReservationRecoveryDecision:
    return ReservationRecoveryDecision("BLOCKED", Decimal("0"), Decimal("0"), Decimal("0"), (), reason)
