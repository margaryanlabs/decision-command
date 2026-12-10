"""Renaissance native admission regression: no provider, DB or live data required."""
import unittest
from unittest.mock import patch
from veto_research import contextual_agent as a

SCOPE={"symbol":"BTCUSDT","locale":"en","interval":"1h","mode":"research"}

def combined(previous,current):
    return "Previous question / Предыдущий вопрос: "+previous+"\nCurrent question / Текущий вопрос: "+current

class RenaissanceNativeAdmissionTests(unittest.TestCase):
    def test_nonmarket_questions_do_not_inherit_chart(self):
        for question,reason in (("hello","GENERAL_ENGINE_REQUIRED"),("Привет!","GENERAL_ENGINE_REQUIRED"),
            ("what is inflation?","FINANCIAL_ENGINE_REQUIRED"),("что такое облигация?","FINANCIAL_ENGINE_REQUIRED"),
            ("write an essay","NATIVE_INTENT_UNSUPPORTED")):
            with self.subTest(question=question):
                self.assertEqual(a.native_admission(question,SCOPE),reason)
                self.assertEqual(a.native_admission(combined("market",question),SCOPE),reason)

    def test_exact_instrument_mismatch(self):
        for question in ("ETH","ETHUSDT","analyze ETH","цена SOLUSDT"):
            self.assertEqual(a.native_admission(question,SCOPE),"SCOPE_CONFLICT")
        self.assertEqual(a.native_admission("analyze AAPL",SCOPE),"FINANCIAL_ENGINE_REQUIRED")
        for question in ("BTC","BTCUSDT","analyze BTC","цена BTCUSDT","market","макро и память"):
            self.assertIsNone(a.native_admission(question,SCOPE))

    def test_followup_requires_explicit_context(self):
        self.assertEqual(a.native_admission("why?",SCOPE),"CONTEXT_REQUIRED")
        self.assertIsNone(a.native_admission("why?",SCOPE,allow_deferred_context=True))
        self.assertIsNone(a.native_admission(combined("market","why?"),SCOPE))
        self.assertEqual(a.dialogue_topic(combined("market","why?")),("market",["market"]))
        self.assertEqual(a.dialogue_topic(combined("market","write an essay")),("write an essay",[]))
        self.assertEqual(a.dialogue_topic(combined("market","macro")),("macro",["macro"]))
        self.assertEqual(a.native_admission(combined("write an essay","why?"),SCOPE),"CONTEXT_REQUIRED")

    def test_explicit_pilot_followup_preserves_instrument(self):
        for previous in ("BTC","BTCUSDT","analyze BTC","price of BTCUSDT","проанализируй BTC"):
            with self.subTest(previous=previous):
                question=combined(previous,"why?")
                self.assertIsNone(a.native_admission(question,SCOPE))
                self.assertEqual(a.dialogue_topic(question),(previous,["market"]))

    def test_explicit_foreign_prior_does_not_inherit_selected_chart(self):
        for previous in ("ETH","SOLUSDT","price of ETH","analyze SOL","цена ETHUSDT"):
            with self.subTest(previous=previous):
                self.assertEqual(a.native_admission(combined(previous,"why?"),SCOPE),"SCOPE_CONFLICT")
        self.assertEqual(a.native_admission(combined("price of AAPL","why?"),SCOPE),"CONTEXT_REQUIRED")
        self.assertIsNone(a.native_admission(combined("price of ETH","macro"),SCOPE))

    def test_fx_previous_is_not_replayed(self):
        with patch.object(a.fx_conversion,"request",side_effect=lambda text: object() if text=="previous FX conversion" else None):
            self.assertEqual(a.native_admission(combined("previous FX conversion","why?"),SCOPE),"CONTEXT_REQUIRED")

    def test_foreign_symbol_in_natural_market_question(self):
        for question in ("show ETH price today", "какая цена SOL сегодня?",
                         "ETHUSDT market overview", "BTC and ETH market overview"):
            with self.subTest(question=question):
                self.assertEqual(a.native_admission(question,SCOPE),"SCOPE_CONFLICT")
                self.assertFalse(a.planner_allowed(question,SCOPE))
                self.assertEqual(a.native_admission(combined(question,"why?"),SCOPE),"SCOPE_CONFLICT")
        for question in ("show BTC price today","какая цена BTC сегодня?","market overview"):
            self.assertIsNone(a.native_admission(question,SCOPE))

    def test_dedicated_pair_and_volatility_parsers_keep_scope_contract(self):
        pair="correlation between BTC and ETH over 24h"
        volatility="volatility of ETH over 24h"
        self.assertIsNone(a.native_admission(pair,SCOPE))
        self.assertIsNone(a.native_admission(volatility,SCOPE))
        self.assertFalse(a.planner_allowed(pair,SCOPE))
        self.assertFalse(a.planner_allowed(volatility,SCOPE))
        self.assertIsNone(a.cross_market.comparison_request(pair,SCOPE["symbol"]).reason)
        self.assertEqual(a.market_volatility.request(volatility,SCOPE["symbol"]).reason,"INSTRUMENT_MISMATCH")

    def test_non_substantive_prior_is_not_a_native_topic(self):
        for previous in ("what is inflation?", "что такое инфляция?", "hello", "why?"):
            with self.subTest(previous=previous):
                question=combined(previous,"why?")
                self.assertEqual(a.native_admission(question,SCOPE),"CONTEXT_REQUIRED")
                self.assertEqual(a.dialogue_topic(question),("why?",[]))
                self.assertFalse(a.planner_allowed(question,SCOPE))

    def test_combined_dialogue_stays_local_and_fresh_topic_wins(self):
        for current in ("market overview","why?","macro"):
            question=combined("market",current)
            self.assertFalse(a.planner_allowed(question,SCOPE))
            self.assertIsNone(a.native_admission(question,SCOPE))
        self.assertEqual(a.dialogue_topic(combined("macro","market overview")),
                         ("market overview",["market"]))
        self.assertFalse(a.deep_research_requested(combined("market","deep research"),SCOPE))

    def test_external_planner_rejects_unqualified_or_dedicated_requests(self):
        for question in ("hello", "Привет!", "why?", "подробнее", "what is inflation?",
                         "что такое облигация?", "write an essay", "analyze AAPL",
                         "convert 100 EUR to USD", "convert 100 GBP to JPY"):
            with self.subTest(question=question):
                self.assertFalse(a.planner_allowed(question,SCOPE))
                with patch.object(a.copilot,"configured_model") as model:
                    with self.assertRaises(ValueError):
                        a.external_plan(None,"unused",question,SCOPE)
                    model.assert_not_called()
        for question in ("market overview","analyze BTC","BTC","deep research"):
            with self.subTest(question=question):
                self.assertTrue(a.planner_allowed(question,SCOPE))

    def test_deep_mode_retains_explicit_admission(self):
        with patch.object(a,"deep_research_requested",return_value=True):
            self.assertIsNone(a.native_admission("Deep research: BTC",SCOPE))
            self.assertEqual(a.native_admission("hello",SCOPE),"GENERAL_ENGINE_REQUIRED")

if __name__=="__main__":
    unittest.main()
