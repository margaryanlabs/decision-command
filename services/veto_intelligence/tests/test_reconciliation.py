import unittest

from veto_intelligence.order_lifecycle import (
    LifecycleEvent,
    OrderLifecycle,
    OrderState,
    apply_order_event,
)
from veto_intelligence.reconciliation import (
    ExchangeOrderSnapshot,
    PositionSnapshot,
    ReconciliationAction,
    reconcile_orders,
    reconcile_position,
    reconciliation_guard,
)


class ReconciliationTests(unittest.TestCase):
    def active_order(self) -> OrderLifecycle:
        order = OrderLifecycle(
            order_id="order-1",
            client_order_id="veto-1",
            requested_quantity=10.0,
        )
        order = apply_order_event(order, event=LifecycleEvent.SUBMIT, sequence=1)
        return apply_order_event(
            order,
            event=LifecycleEvent.ACK,
            sequence=2,
            exchange_order_id="venue-1",
        )

    def venue_order(
        self,
        *,
        state: str = "NEW",
        filled: float = 0.0,
        average_fill_price: float | None = None,
        client_order_id: str = "veto-1",
        exchange_order_id: str = "venue-1",
    ) -> ExchangeOrderSnapshot:
        return ExchangeOrderSnapshot(
            client_order_id=client_order_id,
            exchange_order_id=exchange_order_id,
            state=state,
            requested_quantity=10.0,
            filled_quantity=filled,
            average_fill_price=average_fill_price,
        )

    def test_matching_snapshot_is_noop_and_allows_new_risk(self):
        findings = reconcile_orders((self.active_order(),), (self.venue_order(),))
        self.assertEqual(len(findings), 1)
        self.assertEqual(findings[0].action, ReconciliationAction.NOOP)
        self.assertTrue(reconciliation_guard(findings).allow_new_risk)

    def test_missing_active_order_is_never_recreated(self):
        findings = reconcile_orders((self.active_order(),), ())
        self.assertEqual(findings[0].action, ReconciliationAction.MARK_LOCAL_UNKNOWN)
        self.assertEqual(findings[0].code, "LOCAL_ACTIVE_ORDER_MISSING_ON_EXCHANGE")
        self.assertFalse(findings[0].recreate_allowed)
        self.assertFalse(reconciliation_guard(findings).allow_new_risk)

    def test_exchange_only_order_is_quarantined_not_cancelled(self):
        findings = reconcile_orders(
            (),
            (
                self.venue_order(
                    client_order_id="external-1",
                    exchange_order_id="venue-external-1",
                ),
            ),
        )
        self.assertEqual(findings[0].action, ReconciliationAction.QUARANTINE_EXTERNAL_ORDER)
        self.assertFalse(findings[0].grants_execution_authority)
        self.assertFalse(reconciliation_guard(findings).allow_new_risk)

    def test_new_venue_fill_requires_adoption_before_new_risk(self):
        findings = reconcile_orders(
            (self.active_order(),),
            (self.venue_order(state="PARTIALLY_FILLED", filled=3.0, average_fill_price=101.0),),
        )
        self.assertEqual(findings[0].action, ReconciliationAction.ADOPT_OBSERVED_STATE)
        self.assertEqual(findings[0].observed_state, OrderState.PARTIALLY_FILLED)
        self.assertEqual(findings[0].observed_filled_quantity, 3.0)
        self.assertFalse(reconciliation_guard(findings).allow_new_risk)

    def test_exchange_cannot_erase_known_fill(self):
        local = self.active_order()
        local = apply_order_event(
            local,
            event=LifecycleEvent.FILL,
            sequence=3,
            fill_quantity=4.0,
            fill_price=100.0,
        )
        findings = reconcile_orders((local,), (self.venue_order(state="NEW", filled=0.0),))
        self.assertEqual(findings[0].action, ReconciliationAction.HALT_NEW_RISK)
        self.assertEqual(findings[0].code, "NON_MONOTONIC_FILL_OBSERVATION")

    def test_unknown_exchange_state_fails_closed(self):
        findings = reconcile_orders(
            (self.active_order(),),
            (self.venue_order(state="MYSTERY_STATE"),),
        )
        self.assertEqual(findings[0].action, ReconciliationAction.HALT_NEW_RISK)
        self.assertEqual(findings[0].code, "UNSUPPORTED_EXCHANGE_ORDER_STATE")

    def test_position_drift_is_investigation_not_execution_authority(self):
        finding = reconcile_position(
            instrument_id="BTCUSDT",
            expected_signed_quantity=1.0,
            exchange_positions=(PositionSnapshot("BTCUSDT", 0.8),),
        )
        self.assertEqual(finding.action, ReconciliationAction.INVESTIGATE_POSITION_DRIFT)
        self.assertFalse(finding.grants_execution_authority)


if __name__ == "__main__":
    unittest.main()
