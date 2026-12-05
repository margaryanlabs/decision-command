import unittest
from test_dialogue import valid
from veto_research.dialogue import validate_reply

MISSING = ('UNAVAILABLE', 'NO_VERIFIED_OBSERVATION', 'NO_MEMORY', 'NO_MACRO_CONTEXT',
           'NO_CURRENT_MACRO_CONTEXT', 'NOT_CONFIGURED', 'NO_WATCHES', 'NO_MICROSTRUCTURE')


class ReplyMissingEvidenceTests(unittest.TestCase):
    def test_missing_states_cannot_carry_facts_or_receipts(self):
        for state in MISSING:
            for extra in ({'facts': {'close': 100}}, {'evidence_id': 'a'*64}):
                reply = dict(valid(), evidence=[{'tool': 'market', 'payload': {'state': state, **extra}}])
                with self.subTest(state=state, extra=extra), self.assertRaisesRegex(ValueError, 'INVALID_REPLY'):
                    validate_reply(reply)

    def test_missing_state_only_payloads_remain_valid(self):
        for state in MISSING:
            reply = dict(valid(), evidence=[{'tool': 'market', 'payload': {'state': state}}])
            with self.subTest(state=state):
                self.assertIs(validate_reply(reply), reply)

    def test_observed_and_historical_receipts_preserved(self):
        for state in ('OBSERVED', 'HISTORICAL_STALE'):
            reply = dict(valid(), evidence=[{'tool': 'market', 'payload': {
                'state': state, 'evidence_id': 'a'*64, 'facts': {'close': 100}}}])
            with self.subTest(state=state):
                self.assertIs(validate_reply(reply), reply)
