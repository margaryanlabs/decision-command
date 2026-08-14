from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Iterable, Literal

Side = Literal["LONG", "SHORT", "FLAT"]


@dataclass(frozen=True)
class LocalOrderState:
    client_order_id: str
    symbol: str
    status: str


@dataclass(frozen=True)
class VenueOrderState:
    client_order_id: str
    symbol: str
    status: str


@dataclass(frozen=True)
class PositionState:
    symbol: str
    side: Side
    qty: Decimal


@dataclass(frozen=True)
class ReconciliationResult:
    healthy: bool
    missing_local_orders: tuple[str, ...]
    missing_exchange_orders: tuple[str, ...]
    position_mismatches: tuple[str, ...]
    detail: str

    def assert_healthy(self) -> None:
        if not self.healthy:
            raise PermissionError(f"execution reconciliation failed: {self.detail}")


OPEN_STATUSES={"PENDING_SUBMIT","ACCEPTED","PARTIALLY_FILLED","NEW","OPEN","LIVE"}


def reconcile(
    local_orders: Iterable[LocalOrderState],
    venue_orders: Iterable[VenueOrderState],
    local_positions: Iterable[PositionState],
    venue_positions: Iterable[PositionState],
    *,
    qty_tolerance: Decimal = Decimal("0.00000001"),
) -> ReconciliationResult:
    local_open={o.client_order_id:o for o in local_orders if o.status.upper() in OPEN_STATUSES}
    venue_open={o.client_order_id:o for o in venue_orders if o.status.upper() in OPEN_STATUSES}
    missing_local=tuple(sorted(set(venue_open)-set(local_open)))
    missing_exchange=tuple(sorted(set(local_open)-set(venue_open)))

    lp={p.symbol:p for p in local_positions if p.side!="FLAT" and abs(p.qty)>qty_tolerance}
    vp={p.symbol:p for p in venue_positions if p.side!="FLAT" and abs(p.qty)>qty_tolerance}
    mismatches=[]
    for symbol in sorted(set(lp)|set(vp)):
        a=lp.get(symbol); b=vp.get(symbol)
        if a is None:
            mismatches.append(f"{symbol}: venue position exists but local state is flat")
            continue
        if b is None:
            mismatches.append(f"{symbol}: local position exists but venue is flat")
            continue
        if a.side!=b.side or abs(abs(a.qty)-abs(b.qty))>qty_tolerance:
            mismatches.append(f"{symbol}: local {a.side} {a.qty} != venue {b.side} {b.qty}")

    healthy=not missing_local and not missing_exchange and not mismatches
    parts=[]
    if missing_local: parts.append(f"{len(missing_local)} venue orders absent locally")
    if missing_exchange: parts.append(f"{len(missing_exchange)} local orders absent at venue")
    if mismatches: parts.append(f"{len(mismatches)} position mismatches")
    detail="reconciled" if healthy else "; ".join(parts)
    return ReconciliationResult(healthy,missing_local,missing_exchange,tuple(mismatches),detail)


@dataclass(frozen=True)
class ReconciliationGate:
    result: ReconciliationResult
    account_snapshot_age_seconds: float
    max_snapshot_age_seconds: float = 5.0

    def assert_new_risk_allowed(self) -> None:
        self.result.assert_healthy()
        if self.account_snapshot_age_seconds > self.max_snapshot_age_seconds:
            raise PermissionError(
                f"account snapshot stale: {self.account_snapshot_age_seconds:.2f}s > {self.max_snapshot_age_seconds:.2f}s"
            )
