from __future__ import annotations

import os
import unittest
from unittest.mock import patch

from veto_intelligence.cross_asset_context import (
    FRED_CROSS_ASSET_SERIES,
    fetch_fred_cross_asset_context,
)


class CrossAssetContextTests(unittest.IsolatedAsyncioTestCase):
    async def test_missing_fred_key_publishes_no_context(self):
        with patch.dict(os.environ, {}, clear=True):
            rows = await fetch_fred_cross_asset_context()
        self.assertEqual(rows, [])

    def test_registry_has_unique_symbols_and_series(self):
        symbols = [row.symbol for row in FRED_CROSS_ASSET_SERIES]
        series = [row.series_id for row in FRED_CROSS_ASSET_SERIES]
        self.assertEqual(len(symbols), len(set(symbols)))
        self.assertEqual(len(series), len(set(series)))

    def test_registry_is_context_only_and_does_not_claim_equity_or_index_prices(self):
        asset_classes = {row.asset_class for row in FRED_CROSS_ASSET_SERIES}
        self.assertTrue({"macro", "rates", "fx", "commodity"}.issubset(asset_classes))
        self.assertNotIn("equity", asset_classes)
        self.assertNotIn("index", asset_classes)
        symbols = {row.symbol for row in FRED_CROSS_ASSET_SERIES}
        self.assertNotIn("XAU", symbols)
        self.assertNotIn("SPX", symbols)
        self.assertNotIn("NVDA", symbols)

    def test_required_ui_context_symbols_are_covered_where_fred_is_authoritative(self):
        symbols = {row.symbol for row in FRED_CROSS_ASSET_SERIES}
        self.assertTrue({"US2Y", "US10Y", "US30Y", "EURUSD", "USDJPY", "GBPUSD", "WTI", "BRENT"}.issubset(symbols))


if __name__ == "__main__":
    unittest.main()
