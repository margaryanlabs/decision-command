from __future__ import annotations

import unittest
from datetime import datetime, timezone

from veto_intelligence.feature_store import (
    FeatureRegistry,
    calculate_derivatives_features,
    calculate_price_features,
    estimate_book_slippage,
)


class FeatureStoreV2Tests(unittest.TestCase):
    def test_price_features_are_versioned_and_bounded(self) -> None:
        closes = [100 + index * 2 for index in range(25)]
        rows = calculate_price_features(
            closes=closes,
            highs=[value + 1 for value in closes],
            lows=[value - 1 for value in closes],
            volumes=[100 + index for index in range(25)],
            periods_per_year=365,
            observed_at=datetime(2026, 8, 14, tzinfo=timezone.utc),
        )
        self.assertGreater(rows["trend_strength"].value, 0.9)
        self.assertEqual(rows["breakout_state"].value, "BREAKOUT")
        self.assertEqual(rows["atr"].calculation_version, "atr-v1")
        self.assertEqual(rows["momentum"].source_inputs, ("close",))

    def test_funding_percentile_requires_sample_support(self) -> None:
        sparse = calculate_derivatives_features(
            funding_history=[0.0001] * 5,
            current_funding=0.0002,
            venue_funding={"a": 0.0001, "b": 0.0002},
            current_oi=110,
            prior_oi=100,
            mark_price=101,
            index_price=100,
        )
        supported = calculate_derivatives_features(
            funding_history=[index / 1_000_000 for index in range(30)],
            current_funding=0.00004,
            venue_funding={"a": 0.0001, "b": 0.0003},
            current_oi=110,
            prior_oi=100,
            mark_price=101,
            index_price=100,
        )
        self.assertIsNone(sparse["funding_percentile"].value)
        self.assertIsNotNone(supported["funding_percentile"].value)
        self.assertAlmostEqual(supported["oi_delta_pct"].value, 10.0)
        self.assertAlmostEqual(supported["basis_bps"].value, 100.0)

    def test_book_walk_scales_with_notional_and_reports_unfilled(self) -> None:
        levels = [(100.0, 1.0), (101.0, 2.0)]
        small = estimate_book_slippage(levels, requested_notional=50.0, reference_price=100.0)
        large = estimate_book_slippage(levels, requested_notional=500.0, reference_price=100.0)
        self.assertEqual(small["unfilled_notional"], 0.0)
        self.assertGreater(large["slippage_bps"], small["slippage_bps"])
        self.assertGreater(large["unfilled_notional"], 0.0)

    def test_registry_has_options_and_cross_venue_definitions(self) -> None:
        registry = FeatureRegistry()
        self.assertEqual(registry.get("risk_reversal_25d").family, "options")
        self.assertEqual(registry.get("spot_perp_divergence").family, "cross_venue")


if __name__ == "__main__":
    unittest.main()
