"""Offline G2 regression: shared validator, both UHI paths, routing policy."""
import unittest
from veto_research.dialogue import validate_reply, EVIDENCE_STATES
from veto_research.unified_dialogue import dispatch_turn, Intent
from veto_research.unified_runtime import persistent_turn
from veto_research.unified_intelligence_policy import Coverage, Mode, Depth, DataScope, Policy, Route, plan

PILOTS = ("BTCUSDT", "ETHUSDT", "SOLUSDT")
MISSING = EVIDENCE_STATES - {"OBSERVED", "HISTORICAL_STALE"}


def reply(*states):
    return {"version": "contextual-agent-v1", "decision": "WAIT",
            "grants_execution_authority": False, "mode": "RULE_BASED",
            "llm_calls_attempted": 0, "quality_claim": "NOT_ESTABLISHED",
            "answer": "Synthetic evidence fixture", "evidence": [
                {"tool": tool, "payload": {"state": state}}
                for tool, state in zip(("market", "challenge", "macro", "memory"), states)]}


def stateless(value):
    return dispatch_turn("analyze BTCUSDT", Intent.AUTO, None, pilot_symbols=PILOTS,
                         native=lambda *_: value, validate_native=validate_reply)


def persistent(value):
    return persistent_turn("analyze BTCUSDT", Intent.AUTO, None, pilot_symbols=PILOTS,
                           run_native=lambda *_: value, validate_native=validate_reply)


class CoverageTests(unittest.TestCase):
    def test_each_missing_state_stateless(self):
        for state in sorted(MISSING):
            with self.subTest(state=state):
                self.assertEqual(stateless(reply(state))["coverage"], "unavailable")

    def test_each_missing_state_persistent(self):
        for state in sorted(MISSING):
            with self.subTest(state=state):
                self.assertEqual(persistent(reply(state))["coverage"], "unavailable")

    def test_mixed_missing_and_policy(self):
        for dispatch in (stateless, persistent):
            result = dispatch(reply("NO_MEMORY", "UNAVAILABLE", "NO_CURRENT_MACRO_CONTEXT"))
            with self.subTest(dispatch=dispatch.__name__):
                route = plan(mode=Mode.CORE, depth=Depth.AUTO, coverage=Coverage(result["coverage"]),
                             scope=DataScope.PUBLIC, public_export_approved=True,
                             policy=Policy(frozenset({Mode.CORE}), frozenset({Depth.MEDIUM}), True))
                self.assertEqual(route.route, Route.LIMITED)
                self.assertEqual(route.reason, "SOURCE_UNAVAILABLE")
                self.assertFalse(route.provider_execution_authorized)
                self.assertFalse(route.budget_reserved)

    def test_observed_and_historical_remain_partial(self):
        for dispatch in (stateless, persistent):
            for state in ("OBSERVED", "HISTORICAL_STALE"):
                with self.subTest(dispatch=dispatch.__name__, state=state):
                    result = dispatch(reply("NO_MEMORY", state))
                    self.assertEqual(result["coverage"], "partial")
                    self.assertEqual(result["external_calls"], 0)
                    self.assertFalse(result["grants_execution_authority"])

    def test_invalid_envelopes_rejected_by_real_validator(self):
        for dispatch in (stateless, persistent):
            for value in (reply(), reply("UNKNOWN"), reply("NO_MEMORY")):
                if value["evidence"] and value["evidence"][0]["payload"]["state"] == "NO_MEMORY":
                    value["evidence"][0]["payload"]["facts"] = {"close": 100}
                with self.subTest(dispatch=dispatch.__name__, value=value), self.assertRaises(ValueError):
                    dispatch(value)
