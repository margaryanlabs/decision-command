import unittest
from copy import deepcopy
from veto_research.agent_evidence import reconcile_common
from test_challenge_reasoning_binding import fixture


def inventory():
    challenge = fixture()
    challenge['reasoning']['facts'] = {'direction_1h': 'UP', 'direction_4h': 'DOWN', 'direction_24h': 'FLAT'}
    market = {k: deepcopy(v) for k, v in challenge.items() if k not in ('reasoning', 'risk_authority')}
    market['facts'] = {'return_1h_pct': 1.0, 'last_complete_4h_return_pct': -2.0, 'return_24h_pct': 0.0}
    memory = {k: deepcopy(v) for k, v in market.items() if k != 'facts'}
    memory['quality_claim'] = 'NOT_ESTABLISHED'
    return [{'tool': 'market', 'payload': market}, {'tool': 'challenge', 'payload': challenge},
            {'tool': 'memory', 'payload': memory}, {'tool': 'macro', 'payload': {'state': 'OBSERVED'}}]


class CrossEngineDirectionsTests(unittest.TestCase):
    def assert_blocked(self, rows):
        self.assertEqual([r['payload']['state'] for r in reconcile_common(rows)],
                         ['UNAVAILABLE', 'UNAVAILABLE', 'UNAVAILABLE', 'OBSERVED'])

    def test_matching_direction_is_preserved(self):
        rows = inventory()
        self.assertEqual(reconcile_common(rows), deepcopy(rows))

    def test_each_conflicting_direction_blocks_common_sections(self):
        for key, value in [('direction_1h', 'DOWN'), ('direction_4h', 'FLAT'), ('direction_24h', 'UP')]:
            with self.subTest(key=key):
                rows = inventory()
                rows[1]['payload']['reasoning']['facts'][key] = value
                self.assert_blocked(rows)

    def test_malformed_return_cannot_establish_direction(self):
        for value in (True, '1', float('nan'), float('inf'), 10**400):
            with self.subTest(value=type(value).__name__):
                rows = inventory()
                rows[0]['payload']['facts']['return_1h_pct'] = value
                self.assert_blocked(rows)

    def test_missing_nested_facts_cannot_establish_agreement(self):
        rows = inventory()
        del rows[1]['payload']['reasoning']['facts']
        self.assert_blocked(rows)

    def test_optional_reasoning_and_specialized_projection_remain_valid(self):
        for index, key in ((1, 'reasoning'), (0, 'facts')):
            rows = inventory()
            del rows[index]['payload'][key]
            self.assertEqual(reconcile_common(rows), deepcopy(rows))
