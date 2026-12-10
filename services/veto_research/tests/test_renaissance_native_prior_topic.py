import sys
from pathlib import Path
import unittest
from unittest.mock import Mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from veto_research.unified_dialogue import (
    Intent, PriorTurn, Target, plan_turn, dispatch_turn, prior_from_history, prior_topic_candidate,
)

PILOT = frozenset({"BTCUSDT", "ETHUSDT", "SOLUSDT"})
BLOCKED = ("what is inflation?", "что такое инфляция?", "hello", "Спасибо!", "why?", "подробнее")


class PriorTopicTests(unittest.TestCase):
    def test_non_substantive_previous_topic_not_admitted(self):
        for previous in BLOCKED:
            with self.subTest(previous=previous):
                self.assertFalse(prior_topic_candidate(previous))
                plan = plan_turn("why?", Intent.AUTO, "BTCUSDT", pilot_symbols=PILOT,
                                 prior=PriorTurn("BTCUSDT", previous))
                self.assertEqual(plan.target, Target.CONTEXT_REQUIRED)
                self.assertFalse(plan.use_previous)

    def test_blocked_dispatch_does_not_combine_or_call_native(self):
        native, validate, combine = Mock(), Mock(), Mock()
        result = dispatch_turn("почему?", Intent.AUTO, "BTCUSDT", pilot_symbols=PILOT,
                               native=native, validate_native=validate, combine=combine,
                               prior=PriorTurn("BTCUSDT", "что такое инфляция?"))
        self.assertEqual(result["reason"], "CONTEXT_REQUIRED")
        self.assertIsNone(result["answer"])
        self.assertFalse(result["context_used"])
        native.assert_not_called()
        validate.assert_not_called()
        combine.assert_not_called()

    def test_history_never_revives_older_topic(self):
        validate = Mock()
        row = {"state":"complete", "locale":"en", "symbol":"BTCUSDT",
               "question":"market overview", "reply":{}}
        for previous in BLOCKED:
            self.assertIsNone(prior_from_history([row, {**row, "question":previous}],
                              locale="en", pilot_symbols=PILOT, validate_native=validate))
        validate.assert_not_called()

    def test_supported_market_topic_still_delegated(self):
        native, validate, combine = Mock(return_value={}), Mock(side_effect=lambda x:x), Mock(return_value="combined")
        result = dispatch_turn("why?", Intent.AUTO, None, pilot_symbols=PILOT,
                               native=native, validate_native=validate, combine=combine,
                               prior=PriorTurn("BTCUSDT", "analyze BTCUSDT"))
        self.assertEqual(result["state"], "NATIVE_RESPONSE")
        self.assertTrue(result["context_used"])
        native.assert_called_once_with("BTCUSDT", "combined")

    def test_fresh_topic_and_invalid_prior(self):
        for previous in (None, "", "x"*1601, "Previous question / Предыдущий вопрос: market"):
            self.assertFalse(prior_topic_candidate(previous))
        for previous in BLOCKED:
            plan = plan_turn("analyze ETHUSDT", Intent.AUTO, None, pilot_symbols=PILOT,
                             prior=PriorTurn("BTCUSDT", previous))
            self.assertEqual(plan.symbol, "ETHUSDT")
            self.assertFalse(plan.use_previous)
