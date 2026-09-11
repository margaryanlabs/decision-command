import unittest

from veto_intelligence.paper_partial_fill import (
    aggregate_modeled_fills,
    build_modeled_slice_fills,
)


class PaperPartialFillTests(unittest.TestCase):
    def test_route_slices_become_multiple_modeled_fills(self) -> None:
        fills = build_modeled_slice_fills(
            approved_notional_usd=500.0,
            reference_price=100.0,
            side="BUY",
            venue_slices=(
                {"venue": "bybit", "notional_usd": 300.0, "estimated_cost_bps": 8.0},
                {"venue": "binance", "notional_usd": 200.0, "estimated_cost_bps": 10.0},
            ),
            fallback_execution_cost_bps=12.0,
        )
        self.assertEqual(len(fills), 2)
        self.assertEqual([row.sequence for row in fills], [1, 2])
        self.assertEqual([row.venue for row in fills], ["bybit", "binance"])
        self.assertAlmostEqual(sum(row.filled_notional_usd for row in fills), 500.0)
        self.assertGreater(fills[1].fill_price, fills[0].fill_price)

    def test_slices_are_capped_at_approved_notional(self) -> None:
        fills = build_modeled_slice_fills(
            approved_notional_usd=500.0,
            reference_price=100.0,
            side="SELL",
            venue_slices=(
                {"venue": "bybit", "notional_usd": 400.0, "estimated_cost_bps": 5.0},
                {"venue": "binance", "notional_usd": 400.0, "estimated_cost_bps": 7.0},
            ),
            fallback_execution_cost_bps=10.0,
        )
        self.assertAlmostEqual(fills[0].filled_notional_usd, 400.0)
        self.assertAlmostEqual(fills[1].filled_notional_usd, 100.0)

    def test_partial_route_is_explicit_not_failure(self) -> None:
        fills = build_modeled_slice_fills(
            approved_notional_usd=500.0,
            reference_price=100.0,
            side="BUY",
            venue_slices=(
                {"venue": "bybit", "notional_usd": 350.0, "estimated_cost_bps": 8.0},
            ),
            fallback_execution_cost_bps=8.0,
        )
        aggregate = aggregate_modeled_fills(500.0, fills)
        self.assertIsNotNone(aggregate)
        assert aggregate is not None
        self.assertEqual(aggregate.state, "PARTIALLY_FILLED")
        self.assertEqual(aggregate.fill_ratio, 0.7)

    def test_invalid_route_fails_closed(self) -> None:
        fills = build_modeled_slice_fills(
            approved_notional_usd=500.0,
            reference_price=100.0,
            side="BUY",
            venue_slices=(
                {"venue": "", "notional_usd": 500.0, "estimated_cost_bps": 8.0},
                {"venue": "bybit", "notional_usd": -1.0, "estimated_cost_bps": 8.0},
            ),
            fallback_execution_cost_bps=8.0,
        )
        self.assertEqual(fills, ())
        self.assertIsNone(aggregate_modeled_fills(500.0, fills))


if __name__ == "__main__":
    unittest.main()
