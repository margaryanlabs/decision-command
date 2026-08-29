import unittest

from veto_intelligence.order_lifecycle import (
    LifecycleEvent,
    OrderLifecycle,
    OrderState,
    apply_order_event,
)


class OrderLifecycleTests(unittest.TestCase):
    def order(self) -> OrderLifecycle:
        return OrderLifecycle(
            order_id="order-1",
            client_order_id="veto-1",
            requested_quantity=10.0,
        )

    def test_submit_ack_partial_fill_and_fill_are_monotonic(self):
        order = apply_order_event(self.order(), event=LifecycleEvent.SUBMIT, sequence=1)
        order = apply_order_event(
            order,
            event=LifecycleEvent.ACK,
            sequence=2,
            exchange_order_id="venue-1",
        )
        order = apply_order_event(
            order,
            event=LifecycleEvent.FILL,
            sequence=3,
            fill_quantity=4.0,
            fill_price=100.0,
        )
        self.assertEqual(order.state, OrderState.PARTIALLY_FILLED)
        self.assertEqual(order.filled_quantity, 4.0)
        order = apply_order_event(
            order,
            event=LifecycleEvent.FILL,
            sequence=4,
            fill_quantity=6.0,
            fill_price=110.0,
        )
        self.assertEqual(order.state, OrderState.FILLED)
        self.assertEqual(order.filled_quantity, 10.0)
        self.assertAlmostEqual(order.average_fill_price or 0.0, 106.0)

    def test_duplicate_sequence_is_idempotent(self):
        submitted = apply_order_event(self.order(), event=LifecycleEvent.SUBMIT, sequence=1)
        duplicate = apply_order_event(
            submitted,
            event=LifecycleEvent.ACK,
            sequence=1,
            exchange_order_id="venue-1",
        )
        self.assertEqual(duplicate, submitted)

    def test_terminal_order_rejects_newer_transition(self):
        order = apply_order_event(self.order(), event=LifecycleEvent.SUBMIT, sequence=1)
        order = apply_order_event(order, event=LifecycleEvent.REJECT, sequence=2)
        with self.assertRaises(ValueError):
            apply_order_event(order, event=LifecycleEvent.SUBMIT, sequence=3)

    def test_overfill_is_rejected_not_silently_clamped(self):
        order = apply_order_event(self.order(), event=LifecycleEvent.SUBMIT, sequence=1)
        with self.assertRaises(ValueError):
            apply_order_event(
                order,
                event=LifecycleEvent.FILL,
                sequence=2,
                fill_quantity=11.0,
                fill_price=100.0,
            )

    def test_lost_observation_enters_unknown_then_recovers_from_venue(self):
        order = apply_order_event(self.order(), event=LifecycleEvent.SUBMIT, sequence=1)
        order = apply_order_event(
            order,
            event=LifecycleEvent.ACK,
            sequence=2,
            exchange_order_id="venue-1",
        )
        order = apply_order_event(
            order,
            event=LifecycleEvent.OBSERVATION_LOST,
            sequence=3,
        )
        self.assertEqual(order.state, OrderState.UNKNOWN)
        recovered = apply_order_event(
            order,
            event=LifecycleEvent.OBSERVE_STATE,
            sequence=4,
            observed_state=OrderState.PARTIALLY_FILLED,
            observed_filled_quantity=3.0,
            observed_average_fill_price=105.0,
            exchange_order_id="venue-1",
        )
        self.assertEqual(recovered.state, OrderState.PARTIALLY_FILLED)
        self.assertEqual(recovered.filled_quantity, 3.0)

    def test_observation_cannot_erase_known_fill(self):
        order = apply_order_event(self.order(), event=LifecycleEvent.SUBMIT, sequence=1)
        order = apply_order_event(
            order,
            event=LifecycleEvent.FILL,
            sequence=2,
            fill_quantity=4.0,
            fill_price=100.0,
        )
        order = apply_order_event(
            order,
            event=LifecycleEvent.OBSERVATION_LOST,
            sequence=3,
        )
        with self.assertRaises(ValueError):
            apply_order_event(
                order,
                event=LifecycleEvent.OBSERVE_STATE,
                sequence=4,
                observed_state=OrderState.ACKNOWLEDGED,
                observed_filled_quantity=0.0,
            )


if __name__ == "__main__":
    unittest.main()
