import unittest
from unittest.mock import Mock
from veto_research.unified_dialogue import Intent, Target, PriorTurn, plan_turn, dispatch_turn, prior_from_history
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
        self.assertEqual(self.dispatch("write an essay", symbol="ETHUSDT")["reason"], "NEEDS_INTENT")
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

    def test_auto_general_no_chart_scope(self):
        for question in ("hello", "Привет!", "как дела?"):
            result = self.dispatch(question, symbol="ETHUSDT")
            self.assertEqual(result["reason"], "GENERAL_ENGINE_REQUIRED")
            self.assertIsNone(result["symbol"])
        self.native.assert_not_called()

    def test_auto_exact_market_command(self):
        self.assertEqual(self.dispatch("analyze BTCUSDT")["state"], "NATIVE_RESPONSE")
        self.native.assert_called_once_with("BTCUSDT", "analyze BTCUSDT")

    def test_scope_conflicts_and_unknown_alias(self):
        self.assertEqual(self.dispatch("analyze ETHUSDT", symbol="BTCUSDT")["reason"], "SCOPE_CONFLICT")
        self.assertEqual(self.dispatch("compare SOLUSDT and ETHUSDT", Intent.FINANCIAL,
                                       "SOLUSDT")["reason"], "SCOPE_CONFLICT")
        self.assertEqual(self.dispatch("analyze BTC")["reason"], "FINANCIAL_ENGINE_REQUIRED")
        self.native.assert_not_called()

    def test_concept_not_market_snapshot(self):
        self.assertEqual(self.dispatch("что такое инфляция?", symbol="BTCUSDT")["reason"],
                         "FINANCIAL_ENGINE_REQUIRED")
        self.native.assert_not_called()

    def test_followup_requires_context(self):
        self.assertEqual(self.dispatch("why?", symbol="BTCUSDT")["reason"], "CONTEXT_REQUIRED")
        self.native.assert_not_called()

    def test_prior_from_latest_matching_completed_row(self):
        row = dict(state="complete", locale="en", symbol="SOLUSDT", question="analyze SOLUSDT",
                   reply={"answer":"fixture"})
        kwargs = dict(locale="en", pilot_symbols=self.pilot, validate_native=self.validate)
        self.assertEqual(prior_from_history([row], **kwargs), PriorTurn("SOLUSDT", "analyze SOLUSDT"))
        for changed in (dict(row,state="failed"), dict(row,state="pending"),
                        dict(row,locale="ru"), dict(row,symbol="AAPL")):
            self.assertIsNone(prior_from_history([row, changed], **kwargs))
        self.assertIsNone(prior_from_history([], **kwargs))
        self.validate.assert_called_once_with(row["reply"])

    def test_followup_reuses_exact_prior_scope(self):
        prior = PriorTurn("SOLUSDT", "analyze SOLUSDT")
        combine = Mock(return_value="combined")
        result = dispatch_turn("why?", Intent.AUTO, None, pilot_symbols=self.pilot,
            native=self.native, validate_native=self.validate, prior=prior, combine=combine)
        combine.assert_called_once_with("why?", prior.question)
        self.native.assert_called_once_with("SOLUSDT", "combined")
        self.assertTrue(result["context_used"])

    def test_followup_scope_change_is_blocked(self):
        result = dispatch_turn("why?", Intent.AUTO, "BTCUSDT", pilot_symbols=self.pilot,
            native=self.native, validate_native=self.validate, prior=PriorTurn("SOLUSDT", "analyze"),
            combine=Mock())
        self.assertEqual(result["reason"], "SCOPE_CONFLICT")
        self.native.assert_not_called()

    def test_forged_context_labels(self):
        with self.assertRaises(ValueError):
            self.dispatch("Previous question / Предыдущий вопрос: analyze")
        self.native.assert_not_called()

    def test_no_source_is_not_knowledge_gap(self):
        self.native.return_value = {"evidence":[{"payload":{"state":"UNAVAILABLE"}}]}
        result = self.dispatch("analyze BTCUSDT")
        self.assertEqual(result["coverage"], "unavailable")
        self.assertEqual(result["external_calls"], 0)

if __name__ == "__main__":
    unittest.main()
