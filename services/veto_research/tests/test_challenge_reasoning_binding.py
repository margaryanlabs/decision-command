import unittest
from veto_research.agent_evidence import check_common

OBSERVED = 1800000000000
CUTOFF = OBSERVED + 1000
SCOPE = {'instrument': 'BTCUSDT', 'venue': 'binance_us', 'market_type': 'spot', 'quote': 'USDT', 'timeframe': '1h'}


def fixture():
    return {'state': 'OBSERVED', 'context': dict(SCOPE), 'evidence_id': 'a'*64,
            'artifact_id': 'b'*64, 'observed_ms': OBSERVED, 'available_ms': OBSERVED,
            'decision': 'WAIT', 'risk_authority': False,
            'reasoning': {'version': 'financial-reasoning-v1', 'scope': dict(SCOPE),
                          'evidence_id': 'a'*64, 'observed_ms': OBSERVED, 'as_of_ms': CUTOFF,
                          'decision': 'WAIT', 'grants_execution_authority': False}}


class ChallengeReasoningBindingTests(unittest.TestCase):
    def test_bound_reasoning_and_optional_absence(self):
        payload = fixture()
        self.assertIsNone(check_common('challenge', payload, CUTOFF))
        payload.pop('reasoning')
        self.assertIsNone(check_common('challenge', payload, CUTOFF))

    def test_wrong_nested_identity_scope_and_observation(self):
        for change in ({'evidence_id': 'c'*64}, {'scope': {**SCOPE, 'instrument': 'ETHUSDT'}},
                       {'observed_ms': OBSERVED-3600000}, {'observed_ms': float(OBSERVED)},
                       {'as_of_ms': float(CUTOFF)}, {'version': 'other'}):
            payload = fixture()
            payload['reasoning'].update(change)
            with self.subTest(change=change), self.assertRaises(ValueError):
                check_common('challenge', payload, CUTOFF)

    def test_nested_authority_is_not_allowed(self):
        for change in ({'decision': 'BUY'}, {'grants_execution_authority': True},
                       {'grants_execution_authority': 0}):
            payload = fixture()
            payload['reasoning'].update(change)
            with self.subTest(change=change), self.assertRaises(ValueError):
                check_common('challenge', payload, CUTOFF)

    def test_malformed_or_stale_reasoning_fails_closed(self):
        for value in ([], 'invalid', {}, {'as_of_ms': CUTOFF}):
            payload = fixture()
            payload['reasoning'] = value
            with self.subTest(value=value), self.assertRaises(ValueError):
                check_common('challenge', payload, CUTOFF)
        payload = fixture()
        payload['state'] = 'HISTORICAL_STALE'
        with self.assertRaises(ValueError):
            check_common('challenge', payload, OBSERVED+7200000)
