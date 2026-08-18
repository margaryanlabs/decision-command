from __future__ import annotations

from dataclasses import dataclass, replace
from enum import StrEnum


ORDER_LIFECYCLE_VERSION = "order-lifecycle-v1"


class OrderState(StrEnum):
    CREATED = "CREATED"
    ACKNOWLEDGED = "ACKNOWLEDGED"
    PARTIALLY_FILLED = "PARTIALLY_FILLED"
    FILLED = "FILLED"
    CANCEL_PENDING = "CANCEL_PENDING"
    CANCELLED = "CANCELLED"
    REPLACE_PENDING = "REPLACE_PENDING"
    REJECTED = "REJECTED"
    EXPIRED = "EXPIRED"


TERMINAL_STATES = {
    OrderState.FILLED,
    OrderState.CANCELLED,
    OrderState.REJECTED,
    OrderState.EXPIRED,
}


@dataclass(slots=True, frozen=True)
class OrderLifecycle:
    order_id: str
    client_order_id: str
    requested_quantity: float
    state: OrderState = OrderState.CREATED
    filled_quantity: float = 0.0
    average_fill_price: float | None = None
    exchange_order_id: str | None = None
    replace_generation: int = 0
    last_sequence: int = 0
    version: str = ORDER_LIFECYCLE_VERSION

    @property
    def remaining_quantity(self) -> float:
        return max(0.0, self.requested_quantity - self.filled_quantity)


class LifecycleEvent(StrEnum):
    ACK = "ACK"
    FILL = "FILL"
    CANCEL_REQUEST = "CANCEL_REQUEST"
    CANCEL_ACK = "CANCEL_ACK"
    REPLACE_REQUEST = "REPLACE_REQUEST"
    REJECT = "REJECT"
    EXPIRE = "EXPIRE"


def apply_order_event(
    order: OrderLifecycle,
    *,
    event: LifecycleEvent,
    sequence: int,
    fill_quantity: float = 0.0,
    fill_price: float | None = None,
    exchange_order_id: str | None = None,
) -> OrderLifecycle:
    if sequence <= order.last_sequence:
        return order
    if order.state in TERMINAL_STATES:
        return replace(order, last_sequence=sequence)

    if event is LifecycleEvent.ACK:
        return replace(
            order,
            state=OrderState.ACKNOWLEDGED,
            exchange_order_id=exchange_order_id or order.exchange_order_id,
            last_sequence=sequence,
        )

    if event is LifecycleEvent.FILL:
        if fill_quantity <= 0 or fill_price is None or fill_price <= 0:
            raise ValueError("Positive fill quantity and price are required")
        accepted = min(fill_quantity, order.remaining_quantity)
        if accepted <= 0:
            return replace(order, last_sequence=sequence)
        old_notional = order.filled_quantity * (order.average_fill_price or 0.0)
        new_filled = order.filled_quantity + accepted
        new_average = (old_notional + accepted * fill_price) / new_filled
        state = (
            OrderState.FILLED
            if new_filled >= order.requested_quantity - 1e-12
            else OrderState.PARTIALLY_FILLED
        )
        return replace(
            order,
            state=state,
            filled_quantity=new_filled,
            average_fill_price=new_average,
            last_sequence=sequence,
        )

    if event is LifecycleEvent.CANCEL_REQUEST:
        return replace(order, state=OrderState.CANCEL_PENDING, last_sequence=sequence)
    if event is LifecycleEvent.CANCEL_ACK:
        return replace(order, state=OrderState.CANCELLED, last_sequence=sequence)
    if event is LifecycleEvent.REPLACE_REQUEST:
        return replace(
            order,
            state=OrderState.REPLACE_PENDING,
            replace_generation=order.replace_generation + 1,
            last_sequence=sequence,
        )
    if event is LifecycleEvent.REJECT:
        return replace(order, state=OrderState.REJECTED, last_sequence=sequence)
    if event is LifecycleEvent.EXPIRE:
        return replace(order, state=OrderState.EXPIRED, last_sequence=sequence)

    raise ValueError(f"Unsupported lifecycle event: {event}")


def replacement_client_order_id(order: OrderLifecycle) -> str:
    return f"{order.client_order_id}:r{order.replace_generation + 1}"
