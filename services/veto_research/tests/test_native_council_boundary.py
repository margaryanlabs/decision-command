import unittest
from veto_research.native_council import review, render

SOURCES = ("bls_cpi", "ecb_fx", "treasury_yields")


def row(tool, payload):
    return {"tool": tool, "payload": payload}


class CouncilBoundaryTests(unittest.TestCase):
    def test_duplicate_section_cannot_be_available(self):
        good = row("market", {"state": "OBSERVED", "calculation_evidence": {"windows": [1]}})
        bad = row("market", {"state": "UNAVAILABLE"})
        for rows in ([bad, good], [good, bad], [good, good]):
            self.assertEqual(review(rows, SOURCES)["roles"][0]["status"], "UNAVAILABLE")

    def test_malformed_inventory_does_not_throw(self):
        for rows in (None, {}, [None], [row("market", None)], [{"tool": []}]):
            self.assertEqual([r["status"] for r in review(rows, SOURCES)["roles"]], ["UNAVAILABLE"]*4)

    def test_macro_placeholders_are_not_available(self):
        for bad in (None, {}, [], "yes", 123):
            facts = {s: {"evidence_id": "a"*64} for s in SOURCES}
            facts["ecb_fx"] = bad
            self.assertEqual(review([row("macro", {"state": "OBSERVED", "facts": facts})], SOURCES)["roles"][2]["status"], "LIMITED")

    def test_valid_coverage_and_no_authority(self):
        facts = {s: {"evidence_id": "a"*64} for s in SOURCES}
        rows = [row("macro", {"state": "OBSERVED", "facts": facts})]
        result = review(rows, SOURCES)
        self.assertEqual(result["roles"][2]["status"], "AVAILABLE")
        self.assertIs(result["independent_agents"], False)
        self.assertIs(result["grants_execution_authority"], False)
        self.assertEqual(result["external_calls"], 0)
        self.assertIn("not independent model votes", render(rows, SOURCES))
