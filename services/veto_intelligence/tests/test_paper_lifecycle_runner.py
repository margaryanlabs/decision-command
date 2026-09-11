import unittest
from datetime import datetime, timezone

from veto_intelligence.paper_lifecycle_runner import (
    PersistedPaperFill,
    aggregate_persisted_fills,
    compute_paper_execution_metrics,
    reconcile_modeled_fill,
    reconcile_modeled_fills,
)


class PaperLifecycleRunnerTests(unittest.TestCase):
    def setUp(self) -> None:
        self.ts = datetime(2026, 8, 29, 3, 30, tzinfo=timezone.utc)

    def _fill(self, sequence: int, notional: float, price: float = 100.1, venue: str = "bybit") -> PersistedPaperFill:
        return PersistedPaperFill(
            fill_id=f"fill-{sequence}",
            sequence=sequence,
            venue=venue,
            reference_price=100.0,
            fill_price=price,
            filled_notional_usd=notional,
            filled_quantity=notional / price,
            filled_at=self.ts,
        )

    def test_clean_modeled_fill_reconciles(self) -> None:
        checks = reconcile_modeled_fill(
            approved_notional_usd=500.0,
            filled_notional_usd=500.0,
            fill_price=100_100.0,
            filled_quantity=500.0 / 100_100.0,
            autonomy_cycle_id="cycle",
            allocation_id="allocation",
            execution_plan_id="plan",
            source_admission_event_ts=self.ts,
        )
        self.assertEqual(len(checks), 1)
        self.assertEqual(checks[0].state, "OK")
        self.assertEqual(checks[0].code, "PAPER_FILL_RECONCILED")

    def test_partial_fill_is_reconciled_not_halted(self) -> None:
        checks = reconcile_modeled_fill(
            approved_notional_usd=500.0,
            filled_notional_usd=450.0,
            fill_price=100.1,
            filled_quantity=450.0 / 100.1,
            autonomy_cycle_id="cycle",
            allocation_id="allocation",
            execution_plan_id="plan",
            source_admission_event_ts=self.ts,
        )
        self.assertEqual(checks[0].state, "OK")
        self.assertEqual(checks[0].code, "PAPER_PARTIAL_FILL_RECONCILED")
        self.assertAlmostEqual(checks[0].detail["fill_ratio"], 0.9)

    def test_multiple_fills_reconcile_to_one_complete_intent(self) -> None:
        fills = (self._fill(1, 300.0, venue="bybit"), self._fill(2, 200.0, price=100.2, venue="binance"))
        checks = reconcile_modeled_fills(
            approved_notional_usd=500.0,
            fills=fills,
            autonomy_cycle_id="cycle",
            allocation_id="allocation",
            execution_plan_id="plan",
            source_admission_event_ts=self.ts,
        )
        self.assertEqual(checks[0].code, "PAPER_FILL_RECONCILED")
        aggregate = aggregate_persisted_fills(500.0, fills)
        self.assertIsNotNone(aggregate)
        assert aggregate is not None
        self.assertEqual(aggregate.state, "FILLED")
        self.assertEqual(aggregate.venues, ("bybit", "binance"))
        self.assertGreater(aggregate.average_fill_price, 100.1)

    def test_overfill_fails_closed(self) -> None:
        checks = reconcile_modeled_fills(
            approved_notional_usd=500.0,
            fills=(self._fill(1, 300.0), self._fill(2, 250.0, venue="binance")),
            autonomy_cycle_id="cycle",
            allocation_id="allocation",
            execution_plan_id="plan",
            source_admission_event_ts=self.ts,
        )
        self.assertTrue(any(row.code == "PAPER_OVERFILL" and row.state == "HALT" for row in checks))

    def test_fill_sequence_gap_fails_closed(self) -> None:
        checks = reconcile_modeled_fills(
            approved_notional_usd=500.0,
            fills=(self._fill(1, 250.0), self._fill(3, 250.0, venue="binance")),
            autonomy_cycle_id="cycle",
            allocation_id="allocation",
            execution_plan_id="plan",
            source_admission_event_ts=self.ts,
        )
        self.assertTrue(any(row.code == "PAPER_FILL_SEQUENCE_GAP" for row in checks))

    def test_missing_lineage_fails_closed(self) -> None:
        checks = reconcile_modeled_fill(
            approved_notional_usd=500.0,
            filled_notional_usd=500.0,
            fill_price=100_100.0,
            filled_quantity=500.0 / 100_100.0,
            autonomy_cycle_id=None,
            allocation_id=None,
            execution_plan_id="plan",
            source_admission_event_ts=None,
        )
        self.assertTrue(any(row.code == "PAPER_LINEAGE_GAP" and row.state == "HALT" for row in checks))

    def test_mismatched_plan_lineage_fails_closed(self) -> None:
        checks = reconcile_modeled_fill(
            approved_notional_usd=500.0,
            filled_notional_usd=500.0,
            fill_price=100_100.0,
            filled_quantity=500.0 / 100_100.0,
            autonomy_cycle_id="cycle",
            allocation_id="allocation",
            execution_plan_id="plan",
            source_admission_event_ts=self.ts,
            lineage_consistent=False,
        )
        self.assertTrue(any(row.code == "PAPER_LINEAGE_MISMATCH" and row.state == "HALT" for row in checks))

    def test_buy_metrics_separate_execution_cost_from_post_fill_adverse_move(self) -> None:
        metrics = compute_paper_execution_metrics(
            side="BUY",
            reference_price=100.0,
            fill_price=100.1,
            requested_notional_usd=500.0,
            filled_notional_usd=450.0,
            horizon_mid_price=99.9,
        )
        self.assertAlmostEqual(metrics.realized_cost_bps, 10.0, places=6)
        self.assertEqual(metrics.fill_ratio, 0.9)
        self.assertGreater(metrics.adverse_selection_bps, 0.0)
        self.assertLess(metrics.signed_post_fill_return_bps, 0.0)

    def test_sell_metrics_detect_adverse_rise_after_fill(self) -> None:
        metrics = compute_paper_execution_metrics(
            side="SELL",
            reference_price=100.0,
            fill_price=99.9,
            requested_notional_usd=500.0,
            filled_notional_usd=500.0,
            horizon_mid_price=100.1,
        )
        self.assertAlmostEqual(metrics.realized_cost_bps, 10.0, places=6)
        self.assertGreater(metrics.adverse_selection_bps, 0.0)
        self.assertLess(metrics.signed_post_fill_return_bps, 0.0)

    def test_favorable_post_fill_move_has_zero_adverse_selection(self) -> None:
        metrics = compute_paper_execution_metrics(
            side="BUY",
            reference_price=100.0,
            fill_price=100.1,
            requested_notional_usd=500.0,
            filled_notional_usd=500.0,
            horizon_mid_price=101.0,
        )
        self.assertEqual(metrics.adverse_selection_bps, 0.0)
        self.assertGreater(metrics.signed_post_fill_return_bps, 0.0)


if __name__ == "__main__":
    unittest.main()
