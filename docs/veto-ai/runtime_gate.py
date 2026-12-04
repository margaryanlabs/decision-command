"""Explicit operator-only QA gate; never a public API or a provider capture."""
import re
import time

SYMBOLS = ('BTCUSDT', 'ETHUSDT', 'SOLUSDT')
STEP = 3_600_000


def require(condition, code):
    if not condition:
        raise ValueError(code)


def receipt(value):
    return isinstance(value, str) and re.fullmatch(r'[a-f0-9]{64}', value) is not None


def observation(reply, symbol, now, tools):
    require(reply.get('version') == 'contextual-agent-v1' and reply.get('mode') == 'RULE_BASED'
            and reply.get('decision') == 'WAIT' and reply.get('grants_execution_authority') is False
            and reply.get('quality_claim') == 'NOT_ESTABLISHED' and reply.get('llm_calls_attempted') == 0,
            'INVALID_AGENT_ENVELOPE')
    require(isinstance(reply.get('answer'), str) and bool(reply['answer'].strip()), 'EMPTY_ANSWER')
    evidence = reply.get('evidence')
    require(isinstance(evidence, list) and all(isinstance(x, dict) for x in evidence), 'INVALID_EVIDENCE')
    require(len(evidence) == len(tools) and {x.get('tool') for x in evidence} == set(tools), 'MISSING_TOOL')
    rows = []
    for item in evidence:
        p = item.get('payload')
        require(isinstance(p, dict) and p.get('state') == 'OBSERVED', 'NO_FRESH_EVIDENCE')
        require(p.get('context') == {'instrument': symbol, 'venue': 'binance_us', 'market_type': 'spot',
                'timeframe': '1h', 'quote': 'USDT'}, 'SCOPE_MISMATCH')
        observed, available = p.get('observed_ms'), p.get('available_ms')
        require(type(observed) is int and type(available) is int and observed % STEP == 0
                and 0 <= now - observed < 2 * STEP and observed <= available <= now, 'STALE_OR_FUTURE')
        require(receipt(p.get('evidence_id')) and receipt(p.get('artifact_id')), 'MISSING_RECEIPT')
        rows.append((observed, available, p['evidence_id'], p['artifact_id']))
    require(len(set(rows)) == 1, 'CONFLICTING_EVIDENCE')
    return rows[0]


def run(request, expected, clock=lambda: int(time.time() * 1000)):
    require(re.fullmatch(r'[a-f0-9]{40}', expected) is not None, 'INVALID_REVISION')
    status, _ = request('GET', '/v1/observatory', None, False)
    require(status == 404, 'UNAUTHENTICATED_ACCESS_NOT_BLOCKED')
    status, health = request('GET', '/health', None, False)
    require(status == 200 and health.get('status') == 'ok', 'HEALTH_UNAVAILABLE')
    status, view = request('GET', '/v1/observatory', None, True)
    require(status == 200 and view.get('version') == 'intelligence-observatory-v1'
            and view.get('grants_execution_authority') is False, 'OBSERVATORY_UNAVAILABLE')
    sections = view.get('sections', {})
    worker = sections.get('worker', {})
    require(worker.get('status') == 'RECENT_HEARTBEAT' and worker.get('source_commit') == expected
            and type(worker.get('age_ms')) is int and 0 <= worker['age_ms'] <= 180000, 'WORKER_REVISION_OR_HEARTBEAT')
    obs = sections.get('observations', {})
    require(obs.get('status') == 'OBSERVED' and sections.get('usage', {}).get('status') == 'OBSERVED', 'TELEMETRY_UNAVAILABLE')
    counts = obs.get('symbols', [])
    require(isinstance(counts, list) and len(counts) == len(SYMBOLS)
            and {r.get('symbol') for r in counts} == set(SYMBOLS), 'MISSING_SYMBOL_TELEMETRY')
    for r in counts:
        require(type(r.get('completed')) is int and r['completed'] >= 2, 'TWO_OBSERVATIONS_NOT_RECORDED')
    results = {}
    for symbol in SYMBOLS:
        def ask(question, tools):
            status, answer = request('POST', '/v1/contextual-agent', {
                'symbol': symbol, 'locale': 'en', 'question': question, 'external_planner': False}, True)
            require(status == 200, 'AGENT_REQUEST_FAILED')
            return observation(answer, symbol, clock(), tools)
        first = ask('Market price and challenge the hypothesis', ('market', 'challenge'))
        second = ask('Previous question: market price. Current question: financial memory history', ('market', 'memory'))
        require(second[0] >= first[0], 'OBSERVATION_REGRESSION')
        results[symbol] = {'first_evidence': first[2], 'second_evidence': second[2],
                           'first_observed_ms': first[0], 'second_observed_ms': second[0]}
    return {'status': 'PRIVATE_AGENT_SMOKE_PASS', 'expected_worker_revision': expected,
            'symbols': results, 'request_count': 6, 'live_sequence_verified': False,
            'api_revision_verified': False, 'browser_verified': False, 'rls_verified': False}


def qa_origin(value):
    from urllib.parse import urlsplit
    parsed = urlsplit(value)
    host = parsed.hostname or ''
    require(parsed.scheme == 'http' and not parsed.username and not parsed.password
            and parsed.path in ('', '/') and not parsed.query and not parsed.fragment
            and parsed.port is not None and (host in ('127.0.0.1', 'localhost', 'veto-intelligence-private-api-afl3')
            or re.fullmatch(r'veto-ai-[a-z0-9-]+-qa(?:-[0-9]+)?(?:\.internal)?', host)), 'NOT_QA_ORIGIN')
    return value.rstrip('/')


def main():
    import json
    import os
    from uuid import UUID
    import httpx
    require(os.getenv('VETO_AI_RUNTIME_QA_APPROVED') == 'true', 'EXPLICIT_QA_APPROVAL_REQUIRED')
    origin = qa_origin(os.environ['VETO_AI_RUNTIME_QA_ORIGIN'])
    token = os.environ['VETO_RESEARCH_GATEWAY_TOKEN']
    require(re.fullmatch(r'[A-Za-z0-9_-]{48,256}', token) is not None, 'INVALID_GATEWAY_TOKEN')
    actor = str(UUID(os.environ['VETO_AI_RUNTIME_QA_ACTOR']))
    expected = os.environ['VETO_AI_RUNTIME_QA_REVISION']
    with httpx.Client(timeout=20, follow_redirects=False, trust_env=False) as client:
        def request(method, path, body, auth):
            headers = {'Accept': 'application/json'}
            if auth:
                headers.update({'Authorization': 'Bearer ' + token, 'X-Veto-Actor': actor})
            with client.stream(method, origin + path, headers=headers, json=body) as response:
                if response.status_code != 200:
                    return response.status_code, {}
                data = bytearray()
                for chunk in response.iter_bytes():
                    require(len(data) + len(chunk) <= 512 * 1024, 'OVERSIZED_REPLY')
                    data.extend(chunk)
                result = json.loads(data)
                require(isinstance(result, dict), 'INVALID_REPLY')
                return response.status_code, result
        print(json.dumps(run(request, expected), sort_keys=True))


if __name__ == '__main__':
    try:
        main()
    except Exception as error:
        # Do not log exception messages containing URLs, secrets or actor data.
        print('HOLD:', type(error).__name__)
        raise SystemExit(1) from None
