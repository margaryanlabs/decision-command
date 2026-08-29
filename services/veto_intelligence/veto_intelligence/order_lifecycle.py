from __future__ import annotations

from dataclasses import dataclass, replace
from enum import StrEnum


ORDER_LIFECYCLE_VERSION = "order-lifecycle-v2-observed"
_EPSILON = 1e-12


class OrderState(StrEnum):
    CREATED = "CREATED"
    SUBMITTED = "SUBMITTED"
    ACKNOWLEDGED = "ACKNOWLEDGED"
    PARTIALLY_FILLED = "PARTIALLY_FILLED"
    FILLED = "FILLED"
    CANCEL_PENDING = "CANCEL_PENDING"
    CANCELLED = "CANCELLED"
    REPLACE_PENDING = "REPLACE_PENDING"
    REJECTED = "REJECTED"
    EXPIRED = "EXPIRED"
    UNKNOWN = "UNKNOWN"


TERMINAL_STATES = frozenset(
    {
        OrderState.FILLED,
        OrderState.CANCELLED,
        OrderState.REJECTED,
        OrderState.EXPIRED,
    }
)
ACTIVE_STATES = frozenset(
    {
        OrderState.CREATED,
        OrderState.SUBMITTED,
        OrderState.ACKNOWLEDGED,
        OrderState.PARTIALLY_FILLED,
        OrderState.CANCEL_PENDING,
        OrderState.REPLACE_PENDING,
        OrderState.UNKNOWN,
    }
)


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

    def __post_init__(self) -> None:
        if not self.order_id.strip() or not self.client_order_id.strip():
            raise ValueError("Order identifiers must not be empty")
        if self.requested_quantity <= 0:
            raise ValueError("Requested quantity must be positive")
        if self.filled_quantity < 0:
            raise ValueError("Filled quantity cannot be negative")
        if self.filled_quantity > self.requested_quantity + _EPSILON:
            raise ValueError("Filled quantity cannot exceed requested quantity")
        if self.average_fill_price is not None and self.average_fill_price <= 0:
            raise ValueError("Average fill price must be positive when present")
        if self.replace_generation < 0 or self.last_sequence < 0:
            raise ValueError("Lifecycle counters cannot be negative")

    @property
    def remaining_quantity(self) -> float:
        return max(0.0, self.requested_quantity - self.filled_quantity)

    @property
    def is_terminal(self) -> bool:
        return self.state in TERMINAL_STATES


class LifecycleEvent(StrEnum):
    SUBMIT = "SUBMIT"
    ACK = "ACK"
    FILL = "FILL"
    CANCEL_REQUEST = "CANCEL_REQUEST"
    CANCEL_ACK = "CANCEL_ACK"
    REPLACE_REQUEST = "REPLACE_REQUEST"
    REJECT = "REJECT"
    EXPIRE = "EXPIRE"
    OBSERVATION_LOST = "OBSERVATION_LOST"
    OBSERVE_STATE = "OBSERVE_STATE"


_ALLOWED_EVENT_STATES: dict[LifecycleEvent, frozenset[OrderState]] = {
    LifecycleEvent.SUBMIT: frozenset({OrderState.CREATED}),
    LifecycleEvent.ACK: frozenset({OrderState.SUBMITTED, OrderState.UNKNOWN}),
    LifecycleEvent.FILL: frozenset(
        {
            OrderState.SUBMITTED,
            OrderState.ACKNOWLEDGED,
            OrderState.PARTIALLY_FILLED,
            OrderState.CANCEL_PENDING,
            OrderState.REPLACE_PENDING,
            OrderState.UNKNOWN,
        }
    ),
    LifecycleEvent.CANCEL_REQUEST: frozenset(
        {OrderState.SUBMITTED, OrderState.ACKNOWLEDGED, OrderState.PARTIALLY_FILLED}
    ),
    LifecycleEvent.CANCEL_ACK: frozenset(
        {
            OrderState.CANCEL_PENDING,
            OrderState.SUBMITTED,
            OrderState.ACKNOWLEDGED,
            OrderState.PARTIALLY_FILLED,
            OrderState.REPLACE_PENDING,
            OrderState.UNKNOWN,
        }
    ),
    LifecycleEvent.REPLACE_REQUEST: frozenset(
        {OrderState.ACKNOWLEDGED, OrderState.PARTIALLY_FILLED}
    ),
    LifecycleEvent.REJECT: frozenset(
        {
            OrderState.CREATED,
            OrderState.SUBMITTED,
            OrderState.REPLACE_PENDING,
            OrderState.UNKNOWN,
        }
    ),
    LifecycleEvent.EXPIRE: frozenset(ACTIVE_STATES),
    LifecycleEvent.OBSERVATION_LOST: frozenset(
        {
            OrderState.SUBMITTED,
            OrderState.ACKNOWLEDGED,
            OrderState.PARTIALLY_FILLED,
            OrderState.CANCEL_PENDING,
            OrderState.REPLACE_PENDING,
        }
    ),
    LifecycleEvent.OBSERVE_STATE: frozenset({OrderState.UNKNOWN}),
}


def _require_event_allowed(order: OrderLifecycle, event: LifecycleEvent) -> None:
    if order.state in TERMINAL_STATES:
        raise ValueError(f"Terminal order {order.state.value} cannot transition")
    allowed = _ALLOWED_EVENT_STATES[event]
    if order.state not in allowed:
        raise ValueError(f"Event {event.value} is invalid from {order.state.value}")


def _observed_state_target(observed_state: OrderState) -> OrderState:
    if observed_state is OrderState.CREATED:
        raise ValueError("UNKNOWN order cannot recover to CREATED from venue observation")
    if observed_state is OrderState.UNKNOWN:
        raise ValueError("Use OBSERVATION_LOST to enter UNKNOWN")
    return observed_state


def apply_order_event(
    order: OrderLifecycle,
    *,
    event: LifecycleEvent,
    sequence: int,
    fill_quantity: float = 0.0,
    fill_price: float | None = None,
    exchange_order_id: str | None = None,
    observed_state: OrderState | None = None,
    observed_filled_quantity: float | None = None,
    observed_average_fill_price: float | None = None,
) -> OrderLifecycle:
    """Apply one strictly ordered lifecycle event.

    Duplicate/out-of-order sequences are idempotently ignored. Newer events must
    obey the state machine. Venue observations may only move filled quantity
    forward; they can never erase an observed fill.
    """
    if sequence <= order.last_sequence:
        return order
    _require_event_allowed(order, event)

    if event is LifecycleEvent.SUBMIT:
        return replace(order, state=OrderState.SUBMITTED, last_sequence=sequence)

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
        if fill_quantity > order.remaining_quantity + _EPSILON:
            raise ValueError("Incremental fill cannot exceed remaining quantity")
        new_filled = order.filled_quantity + fill_quantity
        old_notional = order.filled_quantity * (order.average_fill_price or 0.0)
        new_average = (old_notional + fill_quantity * fill_price) / new_filled
        next_state = (
            OrderState.FILLED
            if new_filled >= order.requested_quantity - _EPSILON
            else OrderState.PARTIALLY_FILLED
        )
        return replace(
            order,
            state=next_state,
            filled_quantity=min(order.requested_quantity, new_filled),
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

    if event is LifecycleEvent.OBSERVATION_LOST:
        return replace(order, state=OrderState.UNKNOWN, last_sequence=sequence)

    if event is LifecycleEvent.OBSERVE_STATE:
        if observed_state is None:
            raise ValueError("Observed state is required")
        target = _observed_state_target(observed_state)
        observed_filled = (
            order.filled_quantity
            if observed_filled_quantity is None
            else float(observed_filled_quantity)
        )
        if observed_filled < order.filled_quantity - _EPSILON:
            raise ValueError("Venue observation cannot decrease filled quantity")
        if observed_filled > order.requested_quantity + _EPSILON:
            raise ValueError("Venue observation cannot exceed requested quantity")
        if observed_filled > 0 and observed_average_fill_price is None and order.average_fill_price is None:
            raise ValueError("Observed filled quantity requires a fill price")
        if observed_average_fill_price is not None and observed_average_fill_price <= 0:
            raise ValueError("Observed average fill price must be positive")
        if target is OrderState.FILLED and observed_filled < order.requested_quantity - _EPSILON:
            raise ValueError("FILLED observation must cover requested quantity")
        if target is OrderState.PARTIALLY_FILLED and not (
            _EPSILON < observed_filled < order.requested_quantity - _EPSILON
        ):
            raise ValueError("PARTIALLY_FILLED observation requires a partial quantity")
        return replace(
            order,
            state=target,
            filled_quantity=min(order.requested_quantity, observed_filled),
            average_fill_price=(
                observed_average_fill_price
                if observed_average_fill_price is not None
                else order.average_fill_price
            ),
            exchange_order_id=exchange_order_id or order.exchange_order_id,
            last_sequence=sequence,
        )

    raise ValueError(f"Unsupported lifecycle event: {event}")


def replacement_client_order_id(order: OrderLifecycle) -> str:
    return f"{order.client_order_id}:r{order.replace_generation + 1}"
