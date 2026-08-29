import unittest
from datetime import datetime, timezone

from veto_intelligence.paper_lifecycle_runner import (
    compute_paper_execution_metrics,
    reconcile_modeled_fill,
)


class PaperLifecycleRunnerTests(unittest.TestCase):
    def setUp(self) -> None:
        self.ts = datetime(2026, 8, 29, 3, 30, tzinfo=timezone.utc)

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

    def test_notional_drift_fails_closed(self) -> None:
        checks = reconcile_modeled_fill(
            approved_notional_usd=500.0,
            filled_notional_usd=450.0,
            fill_price=100_100.0,
            filled_quantity=450.0 / 100_100.0,
            autonomy_cycle_id="cycle",
            allocation_id="allocation",
            execution_plan_id="plan",
            source_admission_event_ts=self.ts,
        )
        self.assertTrue(any(row.code == "PAPER_NOTIONAL_DRIFT" for row in checks))

    def test_buy_metrics_separate_execution_cost_from_post_fill_adverse_move(self) -> None:
        metrics = compute_paper_execution_metrics(
            side="BUY",
            reference_price=100.0,
            fill_price=100.1,
            requested_notional_usd=500.0,
            filled_notional_usd=500.0,
            horizon_mid_price=99.9,
        )
        self.assertAlmostEqual(metrics.realized_cost_bps, 10.0, places=6)
        self.assertEqual(metrics.fill_ratio, 1.0)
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
