import unittest
from unittest.mock import Mock
from veto_research.unified_dialogue import Intent, Target, plan_turn, dispatch_turn
from veto_research.unified_intelligence_policy import Coverage

class UnifiedDialogueTests(unittest.TestCase):
    def setUp(self):
        self.pilot = frozenset(("BTCUSDT", "ETHUSDT", "SOLUSDT"))
        self.native = Mock(return_value={"answer": "native fixture"})
        self.validate = Mock(side_effect=lambda x: x)

    def dispatch(self, question="hello", intent=Intent.AUTO, symbol=None):
        return dispatch_turn(question, intent, symbol, pilot_symbols=self.pilot,
                             native=self.native, validate_native=self.validate)

    def test_general_without_asset(self):
        result = self.dispatch(intent=Intent.GENERAL)
        self.assertEqual(result["reason"], "GENERAL_ENGINE_REQUIRED")
        self.assertIsNone(result["answer"])
        self.native.assert_not_called()

    def test_general_ignores_chart_selection(self):
        result = self.dispatch(intent=Intent.GENERAL, symbol="BTCUSDT")
        self.assertIsNone(result["symbol"])
        self.native.assert_not_called()

    def test_auto_not_forced_to_chart(self):
        self.assertEqual(self.dispatch(symbol="ETHUSDT")["reason"], "NEEDS_INTENT")
        self.native.assert_not_called()

    def test_financial_requires_exact_scope(self):
        for symbol in (None, "BTC", "AAPL", "btcusdt"):
            result = self.dispatch(intent=Intent.FINANCIAL, symbol=symbol)
            self.assertEqual(result["state"], "BLOCKED")
            self.assertIsNone(result["answer"])
        self.native.assert_not_called()

    def test_native_delegation_and_validation(self):
        result = self.dispatch("  analyze  ", Intent.FINANCIAL, "SOLUSDT")
        self.native.assert_called_once_with("SOLUSDT", "analyze")
        self.validate.assert_called_once_with(self.native.return_value)
        self.assertEqual(result["state"], "NATIVE_RESPONSE")
        self.assertEqual(result["external_calls"], 0)
        self.assertFalse(result["grants_execution_authority"])

    def test_native_failure_not_replaced(self):
        self.native.side_effect = RuntimeError("unavailable")
        with self.assertRaises(RuntimeError):
            self.dispatch("analyze", Intent.FINANCIAL, "BTCUSDT")
        self.validate.assert_not_called()

    def test_invalid_native_not_replaced(self):
        self.validate.side_effect = ValueError("invalid evidence")
        with self.assertRaises(ValueError):
            self.dispatch("analyze", Intent.FINANCIAL, "BTCUSDT")

    def test_coverage_not_assumed(self):
        result = plan_turn("analyze", Intent.FINANCIAL, "BTCUSDT", pilot_symbols=self.pilot)
        self.assertEqual(result.target, Target.NATIVE_PILOT)
        self.assertEqual(result.coverage, Coverage.PARTIAL)

    def test_malformed_input(self):
        for question, intent, symbol in ((" ", Intent.GENERAL, None),
                ("x"*1601, Intent.AUTO, None), ("hello", "general", None),
                ("hello", Intent.GENERAL, " BTCUSDT"), ("hello", Intent.GENERAL, 3)):
            with self.assertRaises(ValueError):
                self.dispatch(question, intent, symbol)
        self.native.assert_not_called()

    def test_short_general_but_not_native(self):
        self.assertEqual(self.dispatch("hi", Intent.GENERAL)["state"], "BLOCKED")
        with self.assertRaises(ValueError):
            self.dispatch("hi", Intent.FINANCIAL, "BTCUSDT")
        self.native.assert_not_called()

if __name__ == "__main__":
    unittest.main()
