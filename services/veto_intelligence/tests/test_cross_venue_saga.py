import unittest
from decimal import Decimal

from veto_intelligence.cross_venue_saga import (
    CompensationAction,
    SagaState,
    VenueLegState,
    evaluate_cross_venue_saga,
)


class CrossVenueSagaTests(unittest.TestCase):
    def leg(
        self,
        venue,
        planned,
        filled,
        *,
        open_order=True,
        venue_healthy=True,
        reconciliation_ok=True,
        protective_stop_verified=True,
    ):
        return VenueLegState(
            venue=venue,
            planned_notional_usd=Decimal(planned),
            filled_notional_usd=Decimal(filled),
            open_order=open_order,
            venue_healthy=venue_healthy,
            reconciliation_ok=reconciliation_ok,
            protective_stop_verified=protective_stop_verified,
        )

    def test_completed_when_all_legs_filled(self):
        assessment = evaluate_cross_venue_saga(
            requested_notional_usd=Decimal("10000"),
            legs=(self.leg("Bybit", "6000", "6000", open_order=False), self.leg("OKX", "4000", "4000", open_order=False)),
        )
        self.assertEqual(assessment.state, SagaState.COMPLETED)
        self.assertEqual(assessment.compensation, CompensationAction.NONE)

    def test_degraded_venue_with_small_partial_fill_cancels_remainder(self):
        assessment = evaluate_cross_venue_saga(
            requested_notional_usd=Decimal("10000"),
            legs=(
                self.leg("Bybit", "5000", "1000", venue_healthy=False),
                self.leg("OKX", "5000", "0", open_order=False),
            ),
        )
        self.assertEqual(assessment.state, SagaState.COMPENSATING)
        self.assertEqual(assessment.compensation, CompensationAction.CANCEL_REMAINDER)

    def test_degraded_venue_with_material_partial_fill_requires_hedge(self):
        assessment = evaluate_cross_venue_saga(
            requested_notional_usd=Decimal("10000"),
            legs=(
                self.leg("Bybit", "6000", "3500", venue_healthy=False),
                self.leg("OKX", "4000", "0", open_order=False),
            ),
            maximum_unhedged_fraction=Decimal("0.20"),
        )
        self.assertEqual(assessment.compensation, CompensationAction.HEDGE_EXCESS)
        self.assertFalse(assessment.allow_new_venue_orders)

    def test_unprotected_partial_fill_flattens(self):
        assessment = evaluate_cross_venue_saga(
            requested_notional_usd=Decimal("10000"),
            legs=(self.leg("Bybit", "10000", "3000", protective_stop_verified=False),),
        )
        self.assertEqual(assessment.state, SagaState.HALTED)
        self.assertEqual(assessment.compensation, CompensationAction.FLATTEN_EXPOSURE)
        self.assertIn("UNPROTECTED_EXPOSURE_BYBIT", assessment.reason_codes)

    def test_reconciliation_failure_flattens(self):
        assessment = evaluate_cross_venue_saga(
            requested_notional_usd=Decimal("10000"),
            legs=(self.leg("Bybit", "10000", "2000", reconciliation_ok=False),),
        )
        self.assertEqual(assessment.compensation, CompensationAction.FLATTEN_EXPOSURE)
        self.assertIn("RECONCILIATION_FAILED_BYBIT", assessment.reason_codes)

    def test_partial_fill_with_healthy_active_remainder_may_continue(self):
        assessment = evaluate_cross_venue_saga(
            requested_notional_usd=Decimal("10000"),
            legs=(
                self.leg("Bybit", "5000", "2500", open_order=False),
                self.leg("OKX", "5000", "0", open_order=True),
            ),
            maximum_unhedged_fraction=Decimal("0.30"),
        )
        self.assertEqual(assessment.state, SagaState.PARTIALLY_FILLED)
        self.assertTrue(assessment.allow_new_venue_orders)

    def test_duplicate_venue_leg_halts(self):
        assessment = evaluate_cross_venue_saga(
            requested_notional_usd=Decimal("10000"),
            legs=(self.leg("Bybit", "5000", "0"), self.leg("Bybit", "5000", "0")),
        )
        self.assertEqual(assessment.state, SagaState.HALTED)
        self.assertEqual(assessment.compensation, CompensationAction.HALT_AND_RECONCILE)


if __name__ == "__main__":
    unittest.main()
