import sys
from pathlib import Path
import unittest
from unittest.mock import Mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from veto_research.cross_market import comparison_request
from veto_research.unified_dialogue import Intent, Target, dispatch_turn, plan_turn

PILOT = frozenset({"BTCUSDT", "ETHUSDT", "SOLUSDT"})


class UnifiedPairRoutingTests(unittest.TestCase):
    def test_explicit_pair_routes_to_original_parser(self):
        for question, anchor, peer, hours in (
            ("correlation between BTCUSDT and ETHUSDT over 24h", "BTCUSDT", "ETHUSDT", 24),
            ("корреляция между BTC и ETH за 48 часов", "ETHUSDT", "BTCUSDT", 48),
            ("compare relative returns of SOL and BTC over 48h", "SOLUSDT", "BTCUSDT", 48),
            ("correlation with SOL", "BTCUSDT", "SOLUSDT", 24),
        ):
            for intent in (Intent.AUTO, Intent.FINANCIAL):
                with self.subTest(question=question, intent=intent):
                    native = Mock(side_effect=lambda symbol, text: {"parsed": comparison_request(text, symbol)})
                    result = dispatch_turn(question, intent, anchor, pilot_symbols=PILOT,
                                           native=native, validate_native=lambda x: x)
                    self.assertEqual(result["state"], "NATIVE_RESPONSE")
                    self.assertEqual(result["answer"]["parsed"].peer, peer)
                    self.assertEqual(result["answer"]["parsed"].hours, hours)
                    self.assertEqual(result["symbol"], anchor)
                    self.assertFalse(result["grants_execution_authority"])
                    self.assertEqual(result["external_calls"], 0)
                    native.assert_called_once_with(anchor, question)

    def test_wrong_anchor_and_missing_anchor(self):
        q = "correlation between ETH and SOL over 24h"
        for symbol, reason in (("BTCUSDT", "SCOPE_CONFLICT"), (None, "NEEDS_INSTRUMENT")):
            native = Mock()
            r = dispatch_turn(q, Intent.AUTO, symbol, pilot_symbols=PILOT, native=native, validate_native=Mock())
            self.assertEqual(r["reason"], reason)
            native.assert_not_called()

    def test_unsupported_window_peer_duplicate_and_malformed_scope(self):
        for q in ("correlation between BTC and ETH over 7h", "correlation between BTC and AAPL",
                  "correlation between BTC and BTCUSDT", "correlation with ETH and SOL"):
            with self.subTest(q=q):
                native = Mock()
                r = dispatch_turn(q, Intent.FINANCIAL, "BTCUSDT", pilot_symbols=PILOT,
                                  native=native, validate_native=Mock())
                self.assertEqual(r["reason"], "FINANCIAL_ENGINE_REQUIRED")
                native.assert_not_called()

    def test_disabled_peer_and_nonpilot_anchor_not_admitted(self):
        q = "correlation between BTC and ETH"
        for pilot, anchor in ((frozenset({"BTCUSDT"}), "BTCUSDT"), (PILOT, "AAPL")):
            r = plan_turn(q, Intent.FINANCIAL, anchor, pilot_symbols=pilot)
            self.assertEqual(r.target, Target.FINANCIAL_ENGINE_REQUIRED)

    def test_general_mode_and_unrecognized_comparison_preserve_old_boundary(self):
        q = "correlation between BTC and ETH"
        self.assertEqual(plan_turn(q, Intent.GENERAL, "BTCUSDT", pilot_symbols=PILOT).target,
                         Target.GENERAL_ENGINE_REQUIRED)
        self.assertEqual(plan_turn("compare BTCUSDT and ETHUSDT", Intent.FINANCIAL, "BTCUSDT",
                                   pilot_symbols=PILOT).target, Target.SCOPE_CONFLICT)
