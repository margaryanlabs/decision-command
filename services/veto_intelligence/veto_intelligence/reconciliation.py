from __future__ import annotations

from dataclasses import dataclass
from enum import StrEnum

from .order_lifecycle import ACTIVE_STATES, OrderLifecycle, OrderState


RECONCILIATION_VERSION = "execution-reconciliation-v2-observed"
_EPSILON = 1e-12


class ReconciliationAction(StrEnum):
    NOOP = "NOOP"
    ADOPT_OBSERVED_STATE = "ADOPT_OBSERVED_STATE"
    MARK_LOCAL_UNKNOWN = "MARK_LOCAL_UNKNOWN"
    QUARANTINE_EXTERNAL_ORDER = "QUARANTINE_EXTERNAL_ORDER"
    INVESTIGATE_POSITION_DRIFT = "INVESTIGATE_POSITION_DRIFT"
    HALT_NEW_RISK = "HALT_NEW_RISK"


@dataclass(slots=True, frozen=True)
class ExchangeOrderSnapshot:
    client_order_id: str
    exchange_order_id: str
    state: str
    requested_quantity: float
    filled_quantity: float
    average_fill_price: float | None

    def __post_init__(self) -> None:
        if not self.client_order_id.strip() or not self.exchange_order_id.strip():
            raise ValueError("Exchange order identifiers must not be empty")
        if self.requested_quantity <= 0:
            raise ValueError("Exchange requested quantity must be positive")
        if self.filled_quantity < 0:
            raise ValueError("Exchange filled quantity cannot be negative")
        if self.filled_quantity > self.requested_quantity + _EPSILON:
            raise ValueError("Exchange filled quantity cannot exceed requested quantity")
        if self.average_fill_price is not None and self.average_fill_price <= 0:
            raise ValueError("Exchange average fill price must be positive")


@dataclass(slots=True, frozen=True)
class PositionSnapshot:
    instrument_id: str
    signed_quantity: float


@dataclass(slots=True, frozen=True)
class ReconciliationFinding:
    action: ReconciliationAction
    code: str
    detail: str
    client_order_id: str | None = None
    observed_state: OrderState | None = None
    observed_filled_quantity: float | None = None
    observed_average_fill_price: float | None = None
    exchange_order_id: str | None = None
    recreate_allowed: bool = False
    grants_execution_authority: bool = False
    version: str = RECONCILIATION_VERSION


@dataclass(slots=True, frozen=True)
class ReconciliationGuard:
    allow_new_risk: bool
    unresolved_codes: tuple[str, ...]
    version: str = RECONCILIATION_VERSION


def _parse_exchange_state(raw: str) -> OrderState | None:
    normalized = raw.strip().upper()
    aliases = {
        "NEW": OrderState.ACKNOWLEDGED,
        "OPEN": OrderState.ACKNOWLEDGED,
        "PARTIALLYFILLED": OrderState.PARTIALLY_FILLED,
        "PARTIALLY_FILLED": OrderState.PARTIALLY_FILLED,
        "FILLED": OrderState.FILLED,
        "CANCELED": OrderState.CANCELLED,
        "CANCELLED": OrderState.CANCELLED,
        "REJECTED": OrderState.REJECTED,
        "EXPIRED": OrderState.EXPIRED,
    }
    return aliases.get(normalized)


def _duplicate_ids(values: tuple[str, ...]) -> set[str]:
    seen: set[str] = set()
    duplicates: set[str] = set()
    for value in values:
        if value in seen:
            duplicates.add(value)
        seen.add(value)
    return duplicates


def reconcile_orders(
    local_orders: tuple[OrderLifecycle, ...],
    exchange_orders: tuple[ExchangeOrderSnapshot, ...],
) -> tuple[ReconciliationFinding, ...]:
    """Compare local lifecycle memory with a read-only venue snapshot.

    The function emits evidence only. It never creates, cancels, replaces or
    resubmits an order. In particular, a locally active order that disappears
    from the venue snapshot is marked unresolved and must never be recreated
    automatically: it may have filled or cancelled between observations.
    """
    duplicate_local = _duplicate_ids(tuple(row.client_order_id for row in local_orders))
    duplicate_remote = _duplicate_ids(tuple(row.client_order_id for row in exchange_orders))
    findings: list[ReconciliationFinding] = []

    for client_id in sorted(duplicate_local):
        findings.append(
            ReconciliationFinding(
                ReconciliationAction.HALT_NEW_RISK,
                "DUPLICATE_LOCAL_CLIENT_ORDER_ID",
                "Local lifecycle contains duplicate client order identifiers.",
                client_order_id=client_id,
            )
        )
    for client_id in sorted(duplicate_remote):
        findings.append(
            ReconciliationFinding(
                ReconciliationAction.HALT_NEW_RISK,
                "DUPLICATE_EXCHANGE_CLIENT_ORDER_ID",
                "Venue snapshot contains duplicate client order identifiers.",
                client_order_id=client_id,
            )
        )
    if duplicate_local or duplicate_remote:
        return tuple(findings)

    local = {row.client_order_id: row for row in local_orders}
    remote = {row.client_order_id: row for row in exchange_orders}

    for client_id, snapshot in remote.items():
        known = local.get(client_id)
        if known is None:
            findings.append(
                ReconciliationFinding(
                    ReconciliationAction.QUARANTINE_EXTERNAL_ORDER,
                    "EXTERNAL_ORDER_NOT_OWNED_BY_VETO",
                    "Venue exposes an order absent from VETO lifecycle memory. Quarantine it; do not cancel or manage it automatically.",
                    client_order_id=client_id,
                    exchange_order_id=snapshot.exchange_order_id,
                )
            )
            continue

        observed_state = _parse_exchange_state(snapshot.state)
        if observed_state is None:
            findings.append(
                ReconciliationFinding(
                    ReconciliationAction.HALT_NEW_RISK,
                    "UNSUPPORTED_EXCHANGE_ORDER_STATE",
                    f"Venue state {snapshot.state!r} is not mapped to the canonical lifecycle.",
                    client_order_id=client_id,
                    exchange_order_id=snapshot.exchange_order_id,
                )
            )
            continue

        if abs(snapshot.requested_quantity - known.requested_quantity) > _EPSILON:
            findings.append(
                ReconciliationFinding(
                    ReconciliationAction.HALT_NEW_RISK,
                    "REQUESTED_QUANTITY_DRIFT",
                    f"Local requested={known.requested_quantity:.12g}, venue requested={snapshot.requested_quantity:.12g}.",
                    client_order_id=client_id,
                    observed_state=observed_state,
                    observed_filled_quantity=snapshot.filled_quantity,
                    observed_average_fill_price=snapshot.average_fill_price,
                    exchange_order_id=snapshot.exchange_order_id,
                )
            )
            continue

        if snapshot.filled_quantity < known.filled_quantity - _EPSILON:
            findings.append(
                ReconciliationFinding(
                    ReconciliationAction.HALT_NEW_RISK,
                    "NON_MONOTONIC_FILL_OBSERVATION",
                    f"Venue filled={snapshot.filled_quantity:.12g} is below already observed local filled={known.filled_quantity:.12g}.",
                    client_order_id=client_id,
                    observed_state=observed_state,
                    observed_filled_quantity=snapshot.filled_quantity,
                    observed_average_fill_price=snapshot.average_fill_price,
                    exchange_order_id=snapshot.exchange_order_id,
                )
            )
            continue

        state_drift = observed_state is not known.state
        fill_drift = abs(snapshot.filled_quantity - known.filled_quantity) > _EPSILON
        exchange_id_drift = (
            known.exchange_order_id is not None
            and snapshot.exchange_order_id != known.exchange_order_id
        )
        if exchange_id_drift:
            findings.append(
                ReconciliationFinding(
                    ReconciliationAction.HALT_NEW_RISK,
                    "EXCHANGE_ORDER_ID_DRIFT",
                    f"Local exchange id={known.exchange_order_id}, venue id={snapshot.exchange_order_id}.",
                    client_order_id=client_id,
                    observed_state=observed_state,
                    observed_filled_quantity=snapshot.filled_quantity,
                    observed_average_fill_price=snapshot.average_fill_price,
                    exchange_order_id=snapshot.exchange_order_id,
                )
            )
            continue

        if state_drift or fill_drift or known.exchange_order_id is None:
            findings.append(
                ReconciliationFinding(
                    ReconciliationAction.ADOPT_OBSERVED_STATE,
                    "ORDER_OBSERVATION_DRIFT",
                    "Venue state is newer/different than local lifecycle memory; persist the observation before allowing new risk.",
                    client_order_id=client_id,
                    observed_state=observed_state,
                    observed_filled_quantity=snapshot.filled_quantity,
                    observed_average_fill_price=snapshot.average_fill_price,
                    exchange_order_id=snapshot.exchange_order_id,
                )
            )

    for client_id, known in local.items():
        if known.state in ACTIVE_STATES and client_id not in remote:
            findings.append(
                ReconciliationFinding(
                    ReconciliationAction.MARK_LOCAL_UNKNOWN,
                    "LOCAL_ACTIVE_ORDER_MISSING_ON_EXCHANGE",
                    "Active local order disappeared from the venue snapshot. Mark UNKNOWN and do not recreate or resubmit until independently resolved.",
                    client_order_id=client_id,
                    exchange_order_id=known.exchange_order_id,
                    recreate_allowed=False,
                )
            )

    if not findings:
        return (
            ReconciliationFinding(
                ReconciliationAction.NOOP,
                "ORDERS_IN_SYNC",
                "Local and venue order states are consistent.",
            ),
        )
    return tuple(findings)


def reconciliation_guard(
    findings: tuple[ReconciliationFinding, ...],
) -> ReconciliationGuard:
    """Conservatively block new risk until every non-NOOP finding is resolved."""
    unresolved = tuple(
        finding.code
        for finding in findings
        if finding.action is not ReconciliationAction.NOOP
    )
    return ReconciliationGuard(
        allow_new_risk=not unresolved,
        unresolved_codes=unresolved,
    )


def reconcile_position(
    *,
    instrument_id: str,
    expected_signed_quantity: float,
    exchange_positions: tuple[PositionSnapshot, ...],
    absolute_tolerance: float = 1e-9,
) -> ReconciliationFinding:
    if absolute_tolerance < 0:
        raise ValueError("Position reconciliation tolerance cannot be negative")
    remote = sum(
        row.signed_quantity
        for row in exchange_positions
        if row.instrument_id == instrument_id
    )
    drift = remote - expected_signed_quantity
    if abs(drift) <= absolute_tolerance:
        return ReconciliationFinding(
            ReconciliationAction.NOOP,
            "POSITION_IN_SYNC",
            f"Position {instrument_id} is reconciled.",
        )
    return ReconciliationFinding(
        ReconciliationAction.INVESTIGATE_POSITION_DRIFT,
        "POSITION_DRIFT",
        f"Expected {expected_signed_quantity:.12g}, venue {remote:.12g}, drift {drift:.12g}. New risk must remain blocked until resolved.",
    )
