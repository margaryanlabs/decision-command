import unittest
from veto_research.research_checkpoint import build, restore

QUESTION = "deep research SOL"
SCOPE = {"symbol": "SOLUSDT", "interval": "1h", "locale": "en"}
CUTOFF = 1800000000000


def rows():
    return [{"tool": "market", "payload": {"state": "UNAVAILABLE"}},
            {"tool": "challenge", "payload": {"state": "OBSERVED", "facts": {"close": 100}}}]


class ResearchCheckpointTests(unittest.TestCase):
    def test_detached_prefix_and_exact_replay(self):
        evidence = rows()
        saved = build(QUESTION, SCOPE, CUTOFF, evidence)
        evidence[1]["payload"]["facts"]["close"] = 200
        self.assertEqual(saved["attempted_sections"], 2)
        self.assertNotIn(QUESTION, str(saved))
        verified = restore(saved, QUESTION, SCOPE, CUTOFF, lambda name, payload, cutoff: next(r["payload"] for r in rows() if r["tool"] == name))
        self.assertEqual(verified, rows())

    def test_scope_question_and_cutoff_are_bound(self):
        saved = build(QUESTION, SCOPE, CUTOFF, rows())
        for question, scope, cutoff in ((QUESTION + "?", SCOPE, CUTOFF), (QUESTION, {**SCOPE, "locale": "ru"}, CUTOFF), (QUESTION, SCOPE, CUTOFF+1)):
            with self.subTest(question=question, scope=scope, cutoff=cutoff), self.assertRaisesRegex(ValueError, "CHECKPOINT_MISMATCH"):
                restore(saved, question, scope, cutoff, lambda *_: self.fail("unexpected replay"))

    def test_invalid_prefix_tamper_and_replayed_mismatch(self):
        for invalid in (rows()[::-1], rows()[1:], [rows()[0], rows()[0]]):
            with self.assertRaises(ValueError):
                build(QUESTION, SCOPE, CUTOFF, invalid)
        saved = build(QUESTION, SCOPE, CUTOFF, rows())
        with self.assertRaisesRegex(ValueError, "REPLAY_MISMATCH"):
            restore(saved, QUESTION, SCOPE, CUTOFF, lambda *_: {"state": "UNAVAILABLE"})
        saved["attempted_sections"] = 1
        with self.assertRaisesRegex(ValueError, "CHECKPOINT_MISMATCH"):
            restore(saved, QUESTION, SCOPE, CUTOFF, lambda *_: self.fail("unexpected replay"))

    def test_replay_callback_cannot_mutate_expected_payload(self):
        saved = build(QUESTION, SCOPE, CUTOFF, rows())
        def mutate(name, payload, cutoff):
            payload["state"] = "FORGED"
            return payload
        with self.assertRaisesRegex(ValueError, "REPLAY_MISMATCH"):
            restore(saved, QUESTION, SCOPE, CUTOFF, mutate)

    def test_size_and_serialization_are_bounded(self):
        for payload in ({"state": "OBSERVED", "value": float("nan")}, {"state": "OBSERVED", "value": "x" * 280000}):
            with self.assertRaises(ValueError):
                build(QUESTION, SCOPE, CUTOFF, [{"tool": "market", "payload": payload}])
