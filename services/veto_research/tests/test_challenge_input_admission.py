import unittest
from test_challenge import brief
from veto_research.challenge import evaluate


class ChallengeBoundaryTests(unittest.TestCase):
    def test_oversized_numbers_fail_as_value_error(self):
        for key in ("close", "range_low_24h", "range_high_24h", "last_complete_4h_return_pct", "return_24h_pct"):
            b = brief()
            b["facts"][key] = 10**400
            with self.subTest(key=key), self.assertRaises(ValueError):
                evaluate(b)

    def test_missing_or_malformed_envelope_fails_as_value_error(self):
        for b in (None, [], {}, {**brief(), "facts": None}, {**brief(), "hypothesis": []}, {**brief(), "evidence": {}}, {**brief(), "facts": {"close": 100}}):
            with self.subTest(b=b), self.assertRaises(ValueError):
                evaluate(b)

    def test_valid_decision_retains_research_only_boundary(self):
        result = evaluate(brief(2, -1))
        self.assertEqual(result["decision"], "WAIT")
        self.assertFalse(result["grants_execution_authority"])
        self.assertEqual(result["risk_firewall_status"], "NOT_EVALUATED")
        self.assertIsNone(result["probability"])
        self.assertIsNone(result["expected_value"])
        self.assertIn("TIMEFRAME_CONFLICT", result["reason_codes"])
