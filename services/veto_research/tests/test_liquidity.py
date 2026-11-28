import unittest
from unittest.mock import patch
from decimal import Decimal
from veto_research.liquidity import analyze
import json

RAW = json.dumps({"asks": [["101", "2"], ["102", "10"]], "bids": [["99", "2"], ["98", "10"]]}).encode()
R = {"scope": {"instrument": "BTCUSDT"}, "requested_ms": 1800000000000, "captured_ms": 1800000000100, "facts": {"mid": "100"}, "evidence_id": "fixture"}


class LiquidityTests(unittest.TestCase):
    def result(self):
        with patch("veto_research.microstructure.project", return_value=R):
            return analyze(RAW, R)

    def test_complete_single_level_both_sides(self):
        rows = self.result()["rows"]
        self.assertEqual(Decimal(rows[0]["average_price"]), 101)
        self.assertAlmostEqual(float(rows[3]["average_price"]), 99)
        self.assertAlmostEqual(float(rows[0]["mid_deviation_bps"]), 100)
        self.assertAlmostEqual(float(rows[3]["mid_deviation_bps"]), 100)

    def test_multilevel_average(self):
        r = self.result()["rows"][1]
        self.assertTrue(r["complete"])
        self.assertAlmostEqual(float(r["average_price"]), 1000/(2+798/102))

    def test_insufficient_no_extrapolation(self):
        r = self.result()["rows"][2]
        self.assertFalse(r["complete"])
        self.assertEqual(Decimal(r["observed_quote_usdt"]), 1222)
        self.assertIsNone(r["average_price"])
        self.assertIsNone(r["mid_deviation_bps"])

    def test_replay_mismatch(self):
        with patch("veto_research.microstructure.project", return_value={}):
            with self.assertRaises(ValueError):
                analyze(RAW, R)

    def test_no_authority_and_bound_scope(self):
        r = self.result()
        self.assertEqual(len(r["rows"]), 6)
        self.assertEqual(r["evidence_id"], R["evidence_id"])
        self.assertEqual(r["scope"], R["scope"])
        self.assertFalse(r["grants_execution_authority"])
        self.assertFalse(r["fees_included"])
        self.assertFalse(r["used_for_hypothesis"])


if __name__ == "__main__":
    unittest.main()
