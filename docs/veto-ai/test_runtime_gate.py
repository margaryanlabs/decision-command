import unittest
from runtime_gate import run, qa_origin, STEP, SYMBOLS

NOW = 1_800_000_000_000
SHA = 'a' * 40


def transport(fault=None):
    def request(method, path, body, auth):
        if path == '/health':
            return 200, {'status': 'ok'}
        if path == '/v1/observatory':
            if not auth:
                return (200 if fault == 'auth' else 404), {}
            return 200, {'version': 'intelligence-observatory-v1', 'grants_execution_authority': False,
                'sections': {'worker': {'status': 'RECENT_HEARTBEAT', 'source_commit': 'b'*40 if fault == 'revision' else SHA, 'age_ms': 100},
                'usage': {'status': 'OBSERVED'}, 'observations': {'status': 'OBSERVED', 'symbols': [
                    {'symbol': s, 'completed': 1 if fault == 'count' else 2} for s in SYMBOLS]}}}
        assert auth and body['external_planner'] is False
        tools = ('market', 'memory') if 'history' in body['question'] else ('market', 'challenge')
        rows = [{'tool': tool, 'payload': {'state': 'NO_MEMORY' if fault == 'missing' else 'OBSERVED',
                 'context': {'instrument': 'X' if fault == 'scope' else body['symbol'], 'venue': 'binance_us', 'market_type': 'spot', 'timeframe': '1h', 'quote': 'USDT'},
                 'observed_ms': NOW - (3*STEP if fault == 'stale' else STEP), 'available_ms': NOW,
                 'evidence_id': 'c'*64, 'artifact_id': ('e' if fault == 'conflict' and tool != 'market' else 'd')*64}} for tool in tools]
        return 200, {'version': 'contextual-agent-v1', 'mode': 'RULE_BASED', 'decision': 'WAIT',
                     'grants_execution_authority': fault == 'trade', 'quality_claim': 'NOT_ESTABLISHED',
                     'llm_calls_attempted': 1 if fault == 'llm' else 0, 'answer': 'fixture', 'evidence': rows}
    return request


class GateTests(unittest.TestCase):
    def test_success(self):
        result = run(transport(), SHA, lambda: NOW)
        self.assertEqual(result['status'], 'PRIVATE_AGENT_SMOKE_PASS')
        self.assertEqual(result['request_count'], 6)
        self.assertFalse(result['live_sequence_verified'])
        self.assertFalse(result['api_revision_verified'])

    def test_qa_origin(self):
        self.assertEqual(qa_origin("http://127.0.0.1:10000/"), "http://127.0.0.1:10000")
        for value in ("https://vetointelligence.com:443", "http://localhost:10000/x", "http://user:pass@localhost:10000", "http://evil.com:10000"):
            with self.subTest(value=value), self.assertRaises(ValueError):
                qa_origin(value)

    def test_rejects_faults(self):
        for fault in ('auth', 'revision', 'count', 'missing', 'scope', 'stale', 'conflict', 'trade', 'llm'):
            with self.subTest(fault=fault), self.assertRaises(ValueError):
                run(transport(fault), SHA, lambda: NOW)


if __name__ == '__main__':
    unittest.main()
