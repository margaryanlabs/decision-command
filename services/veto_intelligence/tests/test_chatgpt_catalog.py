from __future__ import annotations

import unittest

from veto_intelligence.chatgpt_catalog import infer_asset_class


class ChatGPTCatalogTests(unittest.TestCase):
    def test_crypto_symbols(self):
        self.assertEqual(infer_asset_class("BTC"), "crypto")
        self.assertEqual(infer_asset_class("ETH-USD"), "crypto")
        self.assertEqual(infer_asset_class("SOL/USD"), "crypto")

    def test_gold_symbols(self):
        self.assertEqual(infer_asset_class("XAU"), "gold")
        self.assertEqual(infer_asset_class("XAUUSD"), "gold")
        self.assertEqual(infer_asset_class("GOLD"), "gold")

    def test_macro_and_index_symbols(self):
        self.assertEqual(infer_asset_class("DXY"), "macro")
        self.assertEqual(infer_asset_class("US10Y"), "macro")
        self.assertEqual(infer_asset_class("SPX"), "index")
        self.assertEqual(infer_asset_class("VIX"), "index")

    def test_unknown_symbol_is_not_misclassified(self):
        self.assertEqual(infer_asset_class("UNKNOWN-ASSET"), "other")


if __name__ == "__main__":
    unittest.main()
