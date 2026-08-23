from __future__ import annotations

from dataclasses import dataclass
from enum import StrEnum

from .order_lifecycle import OrderLifecycle, OrderState


RECONCILIATION_VERSION = "execution-reconciliation-v1"


class ReconciliationAction(StrEnum):
    NOOP = "NOOP"
    ADOPT_EXCHANGE_STATE = "ADOPT_EXCHANGE_STATE"
    CANCEL_ORPHAN_ORDER = "CANCEL_ORPHAN_ORDER"
    INVESTIGATE_POSITION_DRIFT = "INVESTIGATE_POSITION_DRIFT"
    HALT_EXECUTION = "HALT_EXECUTION"


@dataclass(slots=True, frozen=True)
class ExchangeOrderSnapshot:
    client_order_id: str
    exchange_order_id: str
    state: str
    requested_quantity: float
    filled_quantity: float
    average_fill_price: float | None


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
    version: str = RECONCILIATION_VERSION


def reconcile_orders(
    local_orders: tuple[OrderLifecycle, ...],
    exchange_orders: tuple[ExchangeOrderSnapshot, ...],
) -> tuple[ReconciliationFinding, ...]:
    local = {row.client_order_id: row for row in local_orders}
    remote = {row.client_order_id: row for row in exchange_orders}
    findings: list[ReconciliationFinding] = []

    for client_id, snapshot in remote.items():
        known = local.get(client_id)
        if known is None:
            findings.append(
                ReconciliationFinding(
                    ReconciliationAction.CANCEL_ORPHAN_ORDER,
                    "ORPHAN_EXCHANGE_ORDER",
                    f"Exchange has unknown order {snapshot.exchange_order_id}.",
                    client_id,
                )
            )
            continue
        if abs(snapshot.filled_quantity - known.filled_quantity) > 1e-12:
            findings.append(
                ReconciliationFinding(
                    ReconciliationAction.ADOPT_EXCHANGE_STATE,
                    "FILL_DRIFT",
                    f"Local filled={known.filled_quantity:.12g}, exchange filled={snapshot.filled_quantity:.12g}.",
                    client_id,
                )
            )
        elif snapshot.state != known.state.value:
            findings.append(
                ReconciliationFinding(
                    ReconciliationAction.ADOPT_EXCHANGE_STATE,
                    "ORDER_STATE_DRIFT",
                    f"Local state={known.state.value}, exchange state={snapshot.state}.",
                    client_id,
                )
            )

    for client_id, known in local.items():
        if known.state in {OrderState.CREATED, OrderState.ACKNOWLEDGED, OrderState.PARTIALLY_FILLED, OrderState.CANCEL_PENDING, OrderState.REPLACE_PENDING} and client_id not in remote:
            findings.append(
                ReconciliationFinding(
                    ReconciliationAction.HALT_EXECUTION,
                    "LOCAL_ACTIVE_ORDER_MISSING_ON_EXCHANGE",
                    "An active local order disappeared from the exchange snapshot; do not resubmit until resolved.",
                    client_id,
                )
            )

    if not findings:
        findings.append(
            ReconciliationFinding(
                ReconciliationAction.NOOP,
                "ORDERS_IN_SYNC",
                "Local and exchange order states are consistent.",
            )
        )
    return tuple(findings)


def reconcile_position(
    *,
    instrument_id: str,
    expected_signed_quantity: float,
    exchange_positions: tuple[PositionSnapshot, ...],
    absolute_tolerance: float = 1e-9,
) -> ReconciliationFinding:
    remote = sum(
        row.signed_quantity for row in exchange_positions if row.instrument_id == instrument_id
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
        f"Expected {expected_signed_quantity:.12g}, exchange {remote:.12g}, drift {drift:.12g}.",
    )
