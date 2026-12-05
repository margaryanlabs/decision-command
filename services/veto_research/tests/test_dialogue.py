"""Pure boundary checks; live database tests are a separate mandatory gate."""
import unittest
from veto_research.dialogue import combine, validate_reply

def valid():
    return {"version":"contextual-agent-v1","decision":"WAIT","grants_execution_authority":False,
            "mode":"RULE_BASED","llm_calls_attempted":0,"quality_claim":"NOT_ESTABLISHED",
            "answer":"fixture only","evidence":[{"tool":"market","payload":{"state":"UNAVAILABLE"}}]}

class DialogueTests(unittest.TestCase):
    def test_plain(self):
        self.assertEqual(combine("  market  ",None),"market")
    def test_context(self):
        self.assertIn("market",combine("risk","market"))
    def test_context_size(self):
        with self.assertRaises(ValueError):
            combine("risk","x"*1600)
    def test_valid(self):
        self.assertEqual(validate_reply(valid()),valid())
    def test_reject_execution(self):
        with self.assertRaises(ValueError):
            validate_reply(dict(valid(),grants_execution_authority=True))
    def test_reject_llm(self):
        with self.assertRaises(ValueError):
            validate_reply(dict(valid(),llm_calls_attempted=1))
    def test_reject_oversize(self):
        with self.assertRaises(ValueError):
            validate_reply(dict(valid(),answer="a"*500001))
