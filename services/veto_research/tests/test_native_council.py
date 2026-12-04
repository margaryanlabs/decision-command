import unittest
from veto_research.native_council import review, render

SOURCES = ("bls_cpi", "ecb_fx", "treasury_yields")


def evidence(**payloads):
    return [{"tool": name, "payload": payload} for name, payload in payloads.items()]


class NativeCouncilTests(unittest.TestCase):
    def test_observed_sections_without_required_review_inputs_are_limited(self):
        rows = evidence(**{name: {"state": "OBSERVED"} for name in ("market", "challenge", "macro", "memory")})
        self.assertEqual([r["status"] for r in review(rows, SOURCES)["roles"]], ["LIMITED"] * 4)

    def test_mixed_coverage_distinguishes_history_and_partial_macro(self):
        rows = evidence(market={"state": "OBSERVED", "calculation_evidence": {"windows": [1]}},
                        challenge={"state": "OBSERVED", "reasoning": {"decision": "WAIT"}},
                        macro={"state": "OBSERVED", "facts": {"bls_cpi": {}}},
                        memory={"state": "HISTORICAL_STALE", "checkpoint": {"resolved": []}})
        r = review(rows, SOURCES)
        self.assertEqual([x["status"] for x in r["roles"]], ["AVAILABLE", "AVAILABLE", "LIMITED", "HISTORICAL_ONLY"])
        self.assertFalse(r["independent_agents"])
        self.assertFalse(r["grants_execution_authority"])
        self.assertEqual(r["external_calls"], 0)
        self.assertIn("not independent model votes", render(rows, SOURCES))
        self.assertIn("макро: ограничено", render(rows, SOURCES, True))

    def test_absent_sections_and_full_macro(self):
        rows = evidence(macro={"state": "OBSERVED", "facts": {s: {"evidence_id": "a"*64} for s in SOURCES}})
        self.assertEqual([x["status"] for x in review(rows, SOURCES)["roles"]],
                         ["UNAVAILABLE", "UNAVAILABLE", "AVAILABLE", "UNAVAILABLE"])
        self.assertIn("memory: unavailable", render(rows, SOURCES))
