import sys
from pathlib import Path
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from veto_research.native_symbol_scope import conflicting_pilot_symbols

ALIASES = {"BTC":"BTCUSDT", "ETH":"ETHUSDT", "SOL":"SOLUSDT",
           "BTCUSDT":"BTCUSDT", "ETHUSDT":"ETHUSDT", "SOLUSDT":"SOLUSDT"}


def conflicts(text, selected="BTCUSDT"):
    return conflicting_pilot_symbols(text, selected, ALIASES)


class NativeSymbolScopeTests(unittest.TestCase):
    def test_natural_language_foreign_symbol(self):
        for q in ("show ETH price today", "какая цена ETH сегодня?", "analyze eth/usdt", "ETHUSDT market overview"):
            self.assertEqual(conflicts(q), ("ETHUSDT",))

    def test_current_symbol_and_unqualified_market(self):
        for q in ("price of BTC today", "BTCUSDT trend", "market overview", "макро и память"):
            self.assertEqual(conflicts(q), ())

    def test_multiple_symbols_and_duplicates(self):
        self.assertEqual(conflicts("BTC, SOL, ETH and eth"), ("ETHUSDT", "SOLUSDT"))
        self.assertEqual(conflicts("ETHUSDT + ETH", "ETHUSDT"), ())

    def test_not_substrings(self):
        for q in ("method", "ethereal", "solution", "XETHUSDT", "ETHUSDT2", "BTC_ETH", "ETHовый", "неETH"):
            self.assertEqual(conflicts(q), ())

    def test_reject_unbounded_or_nontext(self):
        for q in (None, "x"*1601):
            with self.assertRaises(ValueError):
                conflicts(q)
