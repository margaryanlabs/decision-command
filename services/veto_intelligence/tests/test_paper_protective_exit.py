import unittest

from veto_intelligence.paper_protective_exit import (
    build_protective_quantity_fills,
    evaluate_protective_trigger,
    protective_fill_ratio,
)


class PaperProtectiveExitTests(unittest.TestCase):
    def test_long_stop_and_target_trigger(self) -> None:
        stop = evaluate_protective_trigger(
            entry_side="BUY", stop_price_usd=95.0, target_price_usd=110.0, observed_price_usd=94.5
        )
        target = evaluate_protective_trigger(
            entry_side="BUY", stop_price_usd=95.0, target_price_usd=110.0, observed_price_usd=111.0
        )
        self.assertEqual(stop.kind, "STOP_LOSS")
        self.assertEqual(stop.exit_side, "SELL")
        self.assertEqual(target.kind, "TAKE_PROFIT")
        self.assertEqual(target.exit_side, "SELL")

    def test_short_stop_and_target_trigger(self) -> None:
        stop = evaluate_protective_trigger(
            entry_side="SELL", stop_price_usd=105.0, target_price_usd=90.0, observed_price_usd=106.0
        )
        target = evaluate_protective_trigger(
            entry_side="SELL", stop_price_usd=105.0, target_price_usd=90.0, observed_price_usd=89.0
        )
        self.assertEqual(stop.kind, "STOP_LOSS")
        self.assertEqual(stop.exit_side, "BUY")
        self.assertEqual(target.kind, "TAKE_PROFIT")
        self.assertEqual(target.exit_side, "BUY")

    def test_inside_band_does_not_trigger(self) -> None:
        self.assertIsNone(evaluate_protective_trigger(
            entry_side="BUY", stop_price_usd=95.0, target_price_usd=110.0, observed_price_usd=100.0
        ))

    def test_exit_quantity_is_preserved_across_slippage(self) -> None:
        fills = build_protective_quantity_fills(
            requested_quantity=2.0,
            reference_price=100.0,
            side="BUY",
            venue_slices=(
                {"venue": "bybit", "notional_usd": 100.0, "estimated_cost_bps": 10.0},
                {"venue": "binance", "notional_usd": 100.0, "estimated_cost_bps": 20.0},
            ),
            fallback_execution_cost_bps=25.0,
        )
        self.assertEqual(len(fills), 2)
        self.assertAlmostEqual(sum(row.filled_quantity for row in fills), 2.0, places=10)
        self.assertGreater(sum(row.filled_notional_usd for row in fills), 200.0)
        self.assertEqual(protective_fill_ratio(2.0, fills), 1.0)

    def test_insufficient_route_capacity_is_explicit_partial_exit(self) -> None:
        fills = build_protective_quantity_fills(
            requested_quantity=2.0,
            reference_price=100.0,
            side="SELL",
            venue_slices=({"venue": "bybit", "notional_usd": 100.0, "estimated_cost_bps": 10.0},),
            fallback_execution_cost_bps=10.0,
        )
        self.assertEqual(protective_fill_ratio(2.0, fills), 0.5)


if __name__ == "__main__":
    unittest.main()
