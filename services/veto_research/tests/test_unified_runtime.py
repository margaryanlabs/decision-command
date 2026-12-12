import unittest
from unittest.mock import Mock
from veto_research.unified_runtime import persistent_turn, strict_prior
from veto_research.unified_dialogue import Intent

PILOTS = ("BTCUSDT", "ETHUSDT", "SOLUSDT")

class RuntimeTests(unittest.TestCase):
    def setUp(self):
        self.native = Mock(return_value={"evidence": []})
        self.validate = Mock(side_effect=lambda x: x)
    def run_turn(self, q, intent=Intent.AUTO, symbol=None):
        return persistent_turn(q, intent, symbol, pilot_symbols=PILOTS,
                               run_native=self.native, validate_native=self.validate)
    def test_native_saved(self):
        r = self.run_turn("analyze BTCUSDT")
        self.assertTrue(r["history_saved"])
        self.assertEqual(r["state"], "NATIVE_RESPONSE")
        self.native.assert_called_once_with("BTCUSDT", "analyze BTCUSDT", False)
    def test_general_blocked_without_side_effects(self):
        r = self.run_turn("hello")
        self.assertFalse(r["history_saved"])
        self.native.assert_not_called()
    def test_followup_requires_scope(self):
        self.assertEqual(self.run_turn("why")["reason"], "CONTEXT_REQUIRED")
        self.native.assert_not_called()
        self.assertTrue(self.run_turn("why", symbol="ETHUSDT")["context_used"])
        self.native.assert_called_once_with("ETHUSDT", "why", True)
    def test_conflict(self):
        self.assertEqual(self.run_turn("analyze BTCUSDT", symbol="ETHUSDT")["reason"], "SCOPE_CONFLICT")
        self.native.assert_not_called()
    def test_failure_not_saved(self):
        self.native.side_effect = RuntimeError("commit failed")
        with self.assertRaises(RuntimeError):
            self.run_turn("analyze BTCUSDT")
    def test_strict_prior(self):
        row = dict(state="complete", symbol="BTCUSDT", locale="en", question="analyze BTCUSDT", reply={})
        self.assertEqual(strict_prior([row], symbol="BTCUSDT", locale="en", validate_native=self.validate), row["question"])
        for bad in (dict(state="failed"), dict(symbol="ETHUSDT"), dict(locale="ru")):
            with self.assertRaises(ValueError):
                strict_prior([row, dict(row, **bad)], symbol="BTCUSDT", locale="en", validate_native=self.validate)
    def test_unavailable_evidence(self):
        self.native.return_value = {"evidence": [{"payload": {"state": "UNAVAILABLE"}}]}
        self.assertEqual(self.run_turn("analyze BTCUSDT")["coverage"], "unavailable")

    def test_prior_topic_parity(self):
        from veto_research.unified_dialogue import prior_from_history
        row = dict(state="complete", symbol="BTCUSDT", locale="en",
                   question="analyze BTCUSDT", reply={})
        for question in ("hello", "why", "what is inflation", "привет", "подробнее",
                         "что такое инфляция", " ", "Current question / Текущий вопрос: BTC"):
            with self.subTest(question=question):
                rows = [row, dict(row, question=question)]
                self.validate.reset_mock()
                self.assertIsNone(prior_from_history(rows, locale="en", pilot_symbols=PILOTS,
                                                   validate_native=self.validate))
                with self.assertRaisesRegex(ValueError, "NO_MATCHING_CONTEXT"):
                    strict_prior(rows, symbol="BTCUSDT", locale="en", validate_native=self.validate)
                self.validate.assert_not_called()

    def test_strict_prior_does_not_bypass_latest_turn(self):
        row = dict(state="complete", symbol="BTCUSDT", locale="en",
                   question="analyze BTCUSDT", reply={})
        for change in (dict(state="pending"), dict(state="failed"),
                       dict(symbol="ETHUSDT"), dict(locale="ru")):
            with self.subTest(change=change):
                self.validate.reset_mock()
                with self.assertRaisesRegex(ValueError, "NO_MATCHING_CONTEXT"):
                    strict_prior([row, dict(row, **change)], symbol="BTCUSDT", locale="en",
                                 validate_native=self.validate)
                self.validate.assert_not_called()
        self.assertEqual(strict_prior([row], symbol="BTCUSDT", locale="en",
                                     validate_native=self.validate), row["question"])
        self.validate.assert_called_once_with(row["reply"])
