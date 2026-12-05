import unittest
from test_research_coverage import SOURCES, LABELS
from veto_research.research_coverage import macro_coverage_line


class MacroCoverageBoundaryTests(unittest.TestCase):
    def test_empty_or_invalid_receipt_never_counts(self):
        for row in ({}, None, [], "receipt", True):
            with self.subTest(row=row):
                result = macro_coverage_line({"state": "OBSERVED", "facts": {"bls_cpi": row}}, SOURCES, LABELS, False)
                self.assertTrue(result.startswith("Core macro source coverage: 0/3."))

    def test_malformed_inventory_is_unavailable_without_throwing(self):
        for payload in (None, [], {"state": "OBSERVED", "facts": None}, {"state": "OBSERVED", "facts": SOURCES},
                        {"state": "OBSERVED", "facts": {"bls_cpi": {"receipt": "fixture"}}, "missing": []}):
            with self.subTest(payload=payload):
                result = macro_coverage_line(payload, SOURCES, LABELS, True)
                self.assertTrue(result.startswith("Покрытие основных макроисточников: 0/3."))

    def test_conflicting_missing_inventory_is_not_counted(self):
        payload = {"state": "OBSERVED", "facts": {s: {"receipt": "fixture"} for s in SOURCES},
                   "missing": {"ecb_fx": "STALE"}}
        self.assertEqual(macro_coverage_line(payload, SOURCES, LABELS, False),
                         "Core macro source coverage: 2/3. No verified data: ECB FX.")

    def test_nonempty_reconciled_receipts_preserve_coverage(self):
        payload = {"state": "OBSERVED", "facts": {s: {"receipt": "fixture"} for s in SOURCES}, "missing": {}}
        self.assertEqual(macro_coverage_line(payload, SOURCES, LABELS, False), "Core macro source coverage: 3/3.")
