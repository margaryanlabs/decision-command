import hashlib
import json
import unittest
from copy import deepcopy
from veto_research.research_passport import build_manifest, verify_manifest

SCOPE = {"symbol": "SOLUSDT", "interval": "1h", "locale": "ru"}
CUTOFF = 1800000000000


def evidence():
    return [{"tool": name, "payload": {"state": state}}
            for name, state in zip(("market", "challenge", "macro", "memory"),
                                   ("OBSERVED", "HISTORICAL_STALE", "NO_MACRO_CONTEXT", "UNAVAILABLE"))]


class ResearchPassportTests(unittest.TestCase):
    def test_compatible_fingerprint_and_coverage(self):
        rows = evidence()
        m = build_manifest(rows, SCOPE, CUTOFF)
        raw = json.dumps({"protocol": "deep-research-v1", "scope": SCOPE, "as_of_ms": CUTOFF,
                          "evidence": rows}, sort_keys=True, ensure_ascii=False, separators=(",", ":"), allow_nan=False).encode()
        self.assertEqual(m["evidence_fingerprint"], hashlib.sha256(raw).hexdigest())
        self.assertEqual((m["observed"], m["historical"], m["unavailable"]), (1, 1, 2))
        self.assertEqual(verify_manifest(m, rows, SCOPE, CUTOFF), m)
        self.assertIsNot(verify_manifest(m, rows, SCOPE, CUTOFF), m)

    def test_counters_and_status_cannot_be_overridden(self):
        rows = evidence()
        m = build_manifest(rows, SCOPE, CUTOFF)
        for change in ({"observed": True}, {"observed": 4}, {"unavailable": 0},
                       {"status": "COMPLETE_SECTION_COVERAGE"}, {"extra": "claim"}):
            with self.subTest(change=change), self.assertRaisesRegex(ValueError, "manifest mismatch"):
                verify_manifest({**m, **change}, rows, SCOPE, CUTOFF)

    def test_evidence_scope_cutoff_and_sections_are_bound(self):
        rows = evidence()
        m = build_manifest(rows, SCOPE, CUTOFF)
        changed = deepcopy(rows)
        changed[0]["payload"]["close"] = 999
        altered = deepcopy(m)
        altered["sections"][0]["state"] = "UNAVAILABLE"
        for a, b, c, d in ((m, changed, SCOPE, CUTOFF), (m, rows, {**SCOPE, "locale": "en"}, CUTOFF),
                            (m, rows, SCOPE, CUTOFF+1), (altered, rows, SCOPE, CUTOFF)):
            with self.assertRaisesRegex(ValueError, "manifest mismatch"):
                verify_manifest(a, b, c, d)

    def test_invalid_inventory_fails_closed(self):
        rows = evidence()
        for bad in (rows[::-1], rows[:-1], [rows[0]]*4, [None, *rows[1:]],
                    [{"tool": "market", "payload": {"state": "VERIFIED_PROFIT"}}, *rows[1:]]):
            with self.assertRaises(ValueError):
                build_manifest(bad, SCOPE, CUTOFF)
        for scope in ({**SCOPE, "interval": "4h"}, {**SCOPE, "symbol": "OTHER"}, {**SCOPE, "locale": "hy"}):
            with self.assertRaises(ValueError):
                build_manifest(rows, scope, CUTOFF)

    def test_complete_section_coverage_not_source_proof(self):
        rows = evidence()
        for row in rows:
            row["payload"]["state"] = "OBSERVED"
        m = build_manifest(rows, SCOPE, CUTOFF)
        self.assertEqual(m["status"], "COMPLETE_SECTION_COVERAGE")
        self.assertEqual(m["observed"], 4)
        self.assertNotIn("verified", m)
