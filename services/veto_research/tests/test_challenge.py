import unittest
from veto_research.challenge import evaluate


def brief(move24=2, move4=1, low=90, high=110):
    primary = "UP" if move24 > 0 else "DOWN" if move24 < 0 else "FLAT"
    direction4 = "UP" if move4 > 0 else "DOWN" if move4 < 0 else "FLAT"
    up = {"metric": "closed_price", "operator": ">", "threshold": high}
    down = {"metric": "closed_price", "operator": "<", "threshold": low}
    return {"facts": {"close": 100, "range_low_24h": low, "range_high_24h": high,
                      "return_24h_pct": move24, "last_complete_4h_return_pct": move4},
            "hypothesis": {"direction": primary, "status": "UNPROVEN",
                           "confirmation": up if primary == "UP" else down if primary == "DOWN" else None,
                           "invalidation": down if primary == "UP" else up if primary == "DOWN" else None},
            "evidence": {"id": "a" * 64}, "decision": "WAIT",
            "timeframe_alignment": "ALIGNED" if primary == direction4 else "CONFLICT"}


class ChallengeTests(unittest.TestCase):
    def test_opposite_scenarios(self):
        for value, opposite, op, level in ((2, "DOWN", "<", 90), (-2, "UP", ">", 110)):
            out = evaluate(brief(value, value))
            self.assertEqual(out["alternatives"], [{"direction": opposite, "status": "UNPROVEN",
                "condition": {"metric": "closed_price", "operator": op, "threshold": level}}])
            self.assertEqual(out["decision"], "WAIT")

    def test_conflict_and_flat(self):
        self.assertIn("TIMEFRAME_CONFLICT", evaluate(brief(2, -1))["reason_codes"])
        out = evaluate(brief(0, 0, 100, 100))
        self.assertEqual(len(out["alternatives"]), 2)
        self.assertIn("NO_DIRECTION", out["reason_codes"])
        self.assertIn("ZERO_OBSERVED_RANGE", out["reason_codes"])

    def test_no_authority_or_estimate(self):
        out = evaluate(brief())
        self.assertFalse(out["grants_execution_authority"])
        self.assertIsNone(out["expected_value"])
        self.assertIsNone(out["probability"])
        self.assertEqual(out["risk_firewall_status"], "NOT_EVALUATED")
        self.assertIn("EXECUTION_COSTS", out["missing_risk_inputs"])

    def test_inconsistent_or_nonfinite_input(self):
        for mutate in (lambda b: b["facts"].update(close=float("nan")),
                       lambda b: b["facts"].update(range_high_24h=99),
                       lambda b: b["hypothesis"]["confirmation"].update(threshold=101),
                       lambda b: b.update(timeframe_alignment="CONFLICT"),
                       lambda b: b.update(decision="BUY")):
            b = brief()
            mutate(b)
            with self.assertRaises(ValueError):
                evaluate(b)


if __name__ == "__main__":
    unittest.main()
