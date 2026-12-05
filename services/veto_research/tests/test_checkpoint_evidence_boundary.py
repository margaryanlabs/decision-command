import unittest
from veto_research.research_checkpoint import build, restore
from test_research_checkpoint import QUESTION, SCOPE, CUTOFF, rows


class CheckpointEvidenceBoundaryTests(unittest.TestCase):
    def test_nonstring_nested_keys_cannot_be_coerced(self):
        for key in (1, True, None, 1.5):
            evidence = rows()
            evidence[1]['payload']['facts'] = {key: 100}
            with self.subTest(key=key), self.assertRaises(ValueError):
                build(QUESTION, SCOPE, CUTOFF, evidence)

    def test_replay_cannot_alias_string_key(self):
        evidence = rows()
        evidence[1]['payload']['facts'] = {'1': 100}
        saved = build(QUESTION, SCOPE, CUTOFF, evidence)
        def replay(name, payload, cutoff):
            if name == 'challenge':
                payload['facts'] = {1: 100}
            return payload
        with self.assertRaises(ValueError):
            restore(saved, QUESTION, SCOPE, CUTOFF, replay)

    def test_unknown_or_missing_state_with_facts_is_rejected(self):
        for payload in ({'state': 'FORGED'}, {'state': 'UNAVAILABLE', 'facts': {'close': 100}},
                        {'state': 'NO_MEMORY', 'evidence_id': 'a'*64}):
            with self.subTest(payload=payload), self.assertRaises(ValueError):
                build(QUESTION, SCOPE, CUTOFF, [{'tool': 'market', 'payload': payload}])

    def test_empty_prefix_and_known_missing_state_preserved(self):
        self.assertEqual(build(QUESTION, SCOPE, CUTOFF, [])['attempted_sections'], 0)
        evidence = [{'tool': 'market', 'payload': {'state': 'NO_VERIFIED_OBSERVATION'}}]
        saved = build(QUESTION, SCOPE, CUTOFF, evidence)
        self.assertEqual(restore(saved, QUESTION, SCOPE, CUTOFF, lambda _, payload, __: payload), evidence)
