import unittest
from test_dialogue import valid
from veto_research.dialogue import validate_reply


class NativeReplyContractTests(unittest.TestCase):
    def test_zero_external_calls_requires_integer(self):
        for value in (False, 0.0, None, '0', 1):
            with self.subTest(value=value), self.assertRaisesRegex(ValueError, 'INVALID_REPLY'):
                validate_reply(dict(valid(), llm_calls_attempted=value))

    def test_malformed_evidence_inventory_is_rejected(self):
        for row in (None, [], 'market', {}, {'tool': 'market', 'payload': None},
                    {'tool': 'market', 'payload': {}},
                    {'tool': 'unknown', 'payload': {'state': 'OBSERVED'}},
                    {'tool': 'market', 'payload': {'state': 'BUY'}},
                    {'tool': 'market', 'payload': {'state': 'OBSERVED'}, 'private': True}):
            with self.subTest(row=row), self.assertRaisesRegex(ValueError, 'INVALID_REPLY'):
                validate_reply(dict(valid(), evidence=[row]))

    def test_duplicate_tool_receipts_are_rejected(self):
        row = {'tool': 'market', 'payload': {'state': 'OBSERVED'}}
        with self.assertRaisesRegex(ValueError, 'INVALID_REPLY'):
            validate_reply(dict(valid(), evidence=[row, row]))

    def test_supported_receipts_and_empty_inventory_rejection(self):
        with self.assertRaisesRegex(ValueError, 'INVALID_REPLY'):
            validate_reply(dict(valid(), evidence=[]))
        self.assertEqual(validate_reply(valid()), valid())
        reply = dict(valid(), evidence=[
            {'tool': 'market', 'payload': {'state': 'OBSERVED', 'facts': {'close': 100}}},
            {'tool': 'challenge', 'payload': {'state': 'HISTORICAL_STALE'}},
            {'tool': 'macro', 'payload': {'state': 'NO_MACRO_CONTEXT'}},
            {'tool': 'memory', 'payload': {'state': 'NO_MEMORY'}},
            {'tool': 'sentinel', 'payload': {'state': 'NO_WATCHES'}},
            {'tool': 'microstructure', 'payload': {'state': 'NO_MICROSTRUCTURE'}},
        ])
        self.assertIs(validate_reply(reply), reply)
