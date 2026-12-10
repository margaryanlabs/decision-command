import sys
from pathlib import Path
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from veto_research.sec_signed_change import signed_annual_change, SIGNED_CONCEPTS


def facts(a, b):
    return ({"start": "2024-01-01", "end": "2024-12-31", "filed": "2025-02-15",
             "form": "10-K", "accn": "0000000001-25-000001", "val": a},
            {"start": "2025-01-01", "end": "2025-12-31", "filed": "2026-02-15",
             "form": "10-K/A", "accn": "0000000001-26-000001", "val": b})


class SignedChangeTests(unittest.TestCase):
    def test_nine_sign_transitions(self):
        for a, sa in ((-10, "NEGATIVE"), (0, "ZERO"), (10, "POSITIVE")):
            for b, sb in ((-20, "NEGATIVE"), (0, "ZERO"), (20, "POSITIVE")):
                with self.subTest(a=a, b=b):
                    r = signed_annual_change("NetIncomeLoss", *facts(a, b))
                    self.assertEqual(r["transition"], sa + "_TO_" + sb)
                    self.assertEqual(r["absolute_change_usd"], str(b-a))
                    self.assertEqual(r["direction"], "INCREASED" if b>a else "DECREASED" if b<a else "UNCHANGED")
                    self.assertEqual(r["annual_change_pct"] is not None, a>0 and b>=0)

    def test_negative_to_negative_improvement_and_deterioration(self):
        for a, b, direction in ((-100, -25, "INCREASED"), (-25, -100, "DECREASED"), (-25, -25, "UNCHANGED")):
            r = signed_annual_change("OperatingIncomeLoss", *facts(a, b))
            self.assertEqual(r["direction"], direction)
            self.assertEqual(r["percentage_status"], "NEGATIVE_BASELINE")
            self.assertIsNone(r["annual_change_pct"])

    def test_exact_delta_large_values_and_positive_growth(self):
        r = signed_annual_change("NetIncomeLoss", *facts(-(10**21), 10**21))
        self.assertEqual(r["absolute_change_usd"], str(2*10**21))
        r = signed_annual_change("NetIncomeLoss", *facts(3, 4))
        self.assertEqual(r["annual_change_pct"], "33.3333")
        self.assertEqual(r["percentage_status"], "COMPUTED")

    def test_cash_flow_is_not_labelled_profit(self):
        for concept in SIGNED_CONCEPTS:
            r = signed_annual_change(concept, *facts(-10, 5))
            self.assertEqual(r["concept"], concept)
            self.assertEqual(r["transition"], "NEGATIVE_TO_POSITIVE")
        with self.assertRaises(ValueError):
            signed_annual_change("Revenues", *facts(-10, 5))

    def test_bad_period_value_and_filing(self):
        for k, v in (("start", "2025-01-02"), ("val", True), ("val", 10**22),
                     ("accn", "bad"), ("form", "10-Q"), ("filed", "2025-12-30")):
            a, b = facts(5, -5)
            b[k] = v
            with self.subTest(k=k, v=v), self.assertRaises(ValueError):
                signed_annual_change("NetIncomeLoss", a, b)

    def test_percentage_reason_and_zero_current(self):
        for a, b, reason, pct in ((0, 1, "ZERO_BASELINE", None), (-1, 1, "NEGATIVE_BASELINE", None),
                                  (1, -1, "NEGATIVE_CURRENT", None), (1, 0, "COMPUTED", "-100.0000")):
            r = signed_annual_change("NetIncomeLoss", *facts(a, b))
            self.assertEqual((r["percentage_status"], r["annual_change_pct"]), (reason, pct))

    def test_invalid_shapes_and_non_ascii_accession_fail_closed(self):
        a, b = facts(10, 20)
        for concept in (None, [], {}, 1):
            with self.subTest(concept=concept), self.assertRaises(ValueError):
                signed_annual_change(concept, a, b)
        for prior, current in ((None, b), (a, []), (a, None), ([], b)):
            with self.assertRaises(ValueError):
                signed_annual_change("NetIncomeLoss", prior, current)
        for key in ("start", "end", "filed", "val", "accn", "form"):
            malformed = dict(b)
            del malformed[key]
            with self.subTest(key=key), self.assertRaises(ValueError):
                signed_annual_change("NetIncomeLoss", a, malformed)
        with self.assertRaises(ValueError):
            signed_annual_change("NetIncomeLoss", a, dict(b, accn="０００００００００１-26-000001"))
