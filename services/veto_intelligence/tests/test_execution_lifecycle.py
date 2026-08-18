import unittest

from veto_intelligence.order_lifecycle import (
    LifecycleEvent,
    OrderLifecycle,
    OrderState,
    apply_order_event,
    replacement_client_order_id,
)
from veto_intelligence.reconciliation import (
    ExchangeOrderSnapshot,
    PositionSnapshot,
    ReconciliationAction,
    reconcile_orders,
    reconcile_position,
)


class ExecutionLifecycleTests(unittest.TestCase):
    def test_partial_fills_accumulate_and_weight_average(self):
        order = OrderLifecycle("o1", "decision-1-entry", 2.0)
        order = apply_order_event(order, event=LifecycleEvent.ACK, sequence=1, exchange_order_id="ex1")
        order = apply_order_event(
            order,
            event=LifecycleEvent.FILL,
            sequence=2,
            fill_quantity=0.5,
            fill_price=100.0,
        )
        self.assertEqual(order.state, OrderState.PARTIALLY_FILLED)
        self.assertAlmostEqual(order.remaining_quantity, 1.5)
        order = apply_order_event(
            order,
            event=LifecycleEvent.FILL,
            sequence=3,
            fill_quantity=1.5,
            fill_price=102.0,
        )
        self.assertEqual(order.state, OrderState.FILLED)
        self.assertAlmostEqual(order.average_fill_price, 101.5)

    def test_duplicate_or_old_exchange_sequence_is_ignored(self):
        order = OrderLifecycle("o1", "decision-1-entry", 1.0)
        order = apply_order_event(order, event=LifecycleEvent.ACK, sequence=5)
        duplicate = apply_order_event(
            order,
            event=LifecycleEvent.FILL,
            sequence=5,
            fill_quantity=1.0,
            fill_price=100.0,
        )
        self.assertEqual(duplicate, order)

    def test_replace_generation_produces_new_id(self):
        order = OrderLifecycle("o1", "decision-1-entry", 1.0)
        self.assertEqual(replacement_client_order_id(order), "decision-1-entry:r1")
        order = apply_order_event(order, event=LifecycleEvent.REPLACE_REQUEST, sequence=1)
        self.assertEqual(replacement_client_order_id(order), "decision-1-entry:r2")

    def test_orphan_exchange_order_requests_cancel(self):
        findings = reconcile_orders(
            (),
            (
                ExchangeOrderSnapshot(
                    client_order_id="unknown",
                    exchange_order_id="ex-unknown",
                    state="ACKNOWLEDGED",
                    requested_quantity=1.0,
                    filled_quantity=0.0,
                    average_fill_price=None,
                ),
            ),
        )
        self.assertEqual(findings[0].action, ReconciliationAction.CANCEL_ORPHAN_ORDER)
        self.assertEqual(findings[0].code, "ORPHAN_EXCHANGE_ORDER")

    def test_missing_active_local_order_halts_resubmission(self):
        local = OrderLifecycle(
            "o1",
            "decision-1-entry",
            1.0,
            state=OrderState.ACKNOWLEDGED,
            exchange_order_id="ex1",
        )
        findings = reconcile_orders((local,), ())
        self.assertEqual(findings[0].action, ReconciliationAction.HALT_EXECUTION)

    def test_position_drift_is_detected(self):
        finding = reconcile_position(
            instrument_id="BTC-PERP",
            expected_signed_quantity=1.0,
            exchange_positions=(PositionSnapshot("BTC-PERP", 0.7),),
        )
        self.assertEqual(finding.action, ReconciliationAction.INVESTIGATE_POSITION_DRIFT)
        self.assertEqual(finding.code, "POSITION_DRIFT")


if __name__ == "__main__":
    unittest.main()
