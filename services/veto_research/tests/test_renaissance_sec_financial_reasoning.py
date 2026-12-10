import copy
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from veto_research.sec_financial_reasoning import explain_annual_growth, LABELS


def receipt(concept="Revenues", prior=100, current=120, pct="20.0000"):
    return {"source": "sec_edgar", "metric": "SEC_ANNUAL_GROWTH",
            "observation_period": "2025-12-31", "values": {
                "cik": 1, "concept": concept, "prior_usd": str(prior),
                "current_usd": str(current), "annual_change_pct": pct},
            "inputs": [
                {"start": "2024-01-01", "end": "2024-12-31", "filed": "2025-02-15",
                 "form": "10-K", "accn": "0000000001-25-000001", "val": prior},
                {"start": "2025-01-01", "end": "2025-12-31", "filed": "2026-03-01",
                 "form": "10-K/A", "accn": "0000000001-26-000002", "val": current}]}


class SecFinancialReasoningTests(unittest.TestCase):
    def test_all_concepts_bilingual_and_provenance(self):
        for concept, labels in LABELS.items():
            for ru in (False, True):
                with self.subTest(concept=concept, ru=ru):
                    lines = explain_annual_growth(receipt(concept), ru)
                    self.assertIn(labels[0 if ru else 1], lines[0])
                    self.assertIn("0000000001", lines[0])
                    self.assertIn("+20 USD", lines[1])
                    self.assertIn("+20.0000%", lines[1])
                    self.assertIn("10-K/A 2026-03-01 (0000000001-26-000002)", lines[2])
                    self.assertIn("не устанавливает" if ru else "does not establish", lines[3])

    def test_decline_flat_and_zero_current(self):
        for value, pct, delta in ((75, "-25.0000", "-25"), (100, "0.0000", "+0"),
                                  (0, "-100.0000", "-100")):
            lines = explain_annual_growth(receipt(current=value, pct=pct), False)
            self.assertIn(delta + " USD", lines[1])
            self.assertIn(str(value) + " USD", lines[0])

    def test_exact_absolute_delta_and_fractional_growth(self):
        lines = explain_annual_growth(receipt(prior=3, current=4, pct="33.3333"), False)
        self.assertIn("+1 USD", lines[1])
        self.assertIn("+33.3333%", lines[1])
        lines = explain_annual_growth(receipt(prior=10**20, current=10**20+1, pct="0.0000"), False)
        self.assertIn("+1 USD", lines[1])

    def test_bad_receipt_values_and_periods_fail_closed(self):
        for field, value in (("prior_usd", "101"), ("annual_change_pct", "21.0000"),
                             ("concept", "invented"), ("cik", True)):
            r = receipt()
            r["values"][field] = value
            with self.assertRaises(ValueError):
                explain_annual_growth(r, False)
        for field, value in (("start", "2025-01-02"), ("accn", "fake"), ("form", "10-Q"),
                             ("filed", "2025-12-30"), ("val", True)):
            r = copy.deepcopy(receipt())
            r["inputs"][1][field] = value
            with self.assertRaises(ValueError):
                explain_annual_growth(r, True)

    def test_unsupported_loss_and_zero_baseline_are_not_reinterpreted(self):
        for a, b in ((0, 1), (-100, 50), (100, -5)):
            with self.assertRaises(ValueError):
                explain_annual_growth(receipt("NetIncomeLoss", a, b), False)

    def test_malformed_receipt_shapes_are_consistently_rejected(self):
        invalid = [None, [], {}, {"values": [], "inputs": []}]
        for key, value in (("inputs", None), ("inputs", [{}]), ("inputs", [{}, None]),
                           ("values", [])):
            r = receipt()
            r[key] = value
            invalid.append(r)
        for key in ("source", "metric", "observation_period"):
            r = receipt()
            del r[key]
            invalid.append(r)
        for key in ("concept", "cik", "prior_usd", "current_usd", "annual_change_pct"):
            r = receipt()
            del r["values"][key]
            invalid.append(r)
        r = receipt()
        r["values"]["concept"] = ["Revenues"]
        invalid.append(r)
        for key in ("start", "end", "filed", "val", "accn", "form"):
            r = receipt()
            del r["inputs"][1][key]
            invalid.append(r)
        for item in invalid:
            with self.subTest(item=item), self.assertRaises(ValueError):
                explain_annual_growth(item, False)

    def test_rounded_zero_does_not_hide_nonzero_absolute_change(self):
        for delta in (-1, 1):
            for ru in (False, True):
                with self.subTest(delta=delta, ru=ru):
                    lines = explain_annual_growth(receipt(prior=10**20, current=10**20+delta,
                                                          pct="0.0000"), ru)
                    self.assertIn(f"{delta:+d} USD", lines[1])
                    self.assertIn("0.0000%", lines[1])
                    self.assertIn("округлено" if ru else "rounded", lines[1])
        self.assertNotIn("rounded", explain_annual_growth(receipt(current=100, pct="0.0000"), False)[1])

    def test_non_ascii_financial_identifiers_and_percentages_rejected(self):
        r = receipt()
        r["inputs"][1]["accn"] = "０００００００００１-26-000002"
        with self.assertRaises(ValueError):
            explain_annual_growth(r, False)
        r = receipt(pct="２０.0000")
        with self.assertRaises(ValueError):
            explain_annual_growth(r, False)
