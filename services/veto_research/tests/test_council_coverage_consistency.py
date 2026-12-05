import unittest
from veto_research.native_council import review, render
from veto_research.research_coverage import macro_coverage_line
from test_native_council import SOURCES, evidence

LABELS = {source: (source, source) for source in SOURCES}


def payload(**extra):
    return {"state": "OBSERVED", "facts": {s: {"evidence_id": "a"*64} for s in SOURCES}, **extra}


class CouncilCoverageConsistencyTests(unittest.TestCase):
    def test_missing_core_source_overrides_present_fact(self):
        for source in SOURCES:
            p = payload(missing={source: "STALE"})
            with self.subTest(source=source):
                self.assertIn("2/3", macro_coverage_line(p, SOURCES, LABELS, False))
                self.assertEqual(review(evidence(macro=p), SOURCES)["roles"][2]["status"], "LIMITED")

    def test_malformed_missing_inventory_cannot_be_complete(self):
        for missing in (None, [], "unknown", 1):
            p = payload(missing=missing)
            with self.subTest(missing=missing):
                self.assertIn("0/3", macro_coverage_line(p, SOURCES, LABELS, False))
                self.assertEqual(review(evidence(macro=p), SOURCES)["roles"][2]["status"], "LIMITED")

    def test_other_missing_source_does_not_change_core_coverage(self):
        for p in (payload(), payload(missing={}), payload(missing={"sec_edgar": "UNAVAILABLE"})):
            self.assertIn("3/3", macro_coverage_line(p, SOURCES, LABELS, False))
            self.assertEqual(review(evidence(macro=p), SOURCES)["roles"][2]["status"], "AVAILABLE")

    def test_bilingual_report_preserves_other_roles_and_no_authority(self):
        rows = evidence(market={"state": "OBSERVED", "calculation_evidence": {"windows": [1]}},
                        macro=payload(missing={"ecb_fx": "UNAVAILABLE"}))
        result = review(rows, SOURCES)
        self.assertEqual(result["roles"][0]["status"], "AVAILABLE")
        self.assertIn("macro: limited", render(rows, SOURCES))
        self.assertIn("макро: ограничено", render(rows, SOURCES, True))
        self.assertFalse(result["independent_agents"])
        self.assertFalse(result["grants_execution_authority"])
        self.assertEqual(result["decision"], "WAIT")
