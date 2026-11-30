"""ASGI acceptance of selected actual API handlers, with isolated dependencies.
Not a full module import, database, provider, or deployed runtime test.
"""
import ast
from contextlib import contextmanager
from hmac import compare_digest
import os
from pathlib import Path
import sys
from types import ModuleType, SimpleNamespace
from typing import Annotated, Literal
import unittest
from unittest.mock import patch
from uuid import UUID

import httpx
from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.testclient import TestClient
from pydantic import BaseModel, ConfigDict, Field

SOURCE = Path(__file__).resolve().parents[1] / 'veto_research' / 'api.py'
NAMES = {'operator', 'Actor', 'market_brief_live', 'hypothesis_outcome',
         'MicrostructureRefreshRequest', 'microstructure_refresh'}
ACTOR = UUID('11111111-1111-4111-8111-111111111111')
TOKEN = 's' * 48
HEADERS = {'Authorization': 'Bearer ' + TOKEN, 'X-Veto-Actor': str(ACTOR)}
NOW = 1800000000000
PACKAGE = '_rc_api_fixture'


def selected_api():
    tree = ast.parse(SOURCE.read_text(encoding='utf-8'), filename=str(SOURCE))
    selected = []
    for node in tree.body:
        name = getattr(node, 'name', None)
        if isinstance(node, ast.Assign) and len(node.targets) == 1 and isinstance(node.targets[0], ast.Name):
            name = node.targets[0].id
        if name in NAMES:
            selected.append(node)
    if len(selected) != len(NAMES):
        raise AssertionError('API handler selection incomplete')
    return compile(ast.Module(body=selected, type_ignores=[]), str(SOURCE), 'exec')


class HandlerTests(unittest.TestCase):
    def setUp(self):
        self.calls = []
        self.permit = True
        self.refresh_allowed = True
        self.failure = None
        self.app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
        self.env = patch.dict(os.environ, {'VETO_RESEARCH_GATEWAY_TOKEN': TOKEN,
                             'VETO_MARKET_BRIEF_SOURCE_APPROVED': 'true'}, clear=True)
        self.env.start()
        self.addCleanup(self.env.stop)

        @contextmanager
        def session(actor):
            self.calls.append(('session', actor))
            yield object()

        def quota(conn, actor, purpose, limit):
            self.calls.append(('quota', actor, purpose, limit))
            return self.permit

        def run(symbol, *, client):
            self.calls.append(('market', symbol))
            if self.failure == 'market':
                raise ValueError('invalid base')
            return {'decision': 'WAIT', 'evidence': {'observation_time_ms': NOW}}

        def context(symbol, now):
            self.calls.append(('micro', symbol))
            if self.failure == 'micro':
                raise ValueError('optional snapshot failed')
            return {'facts': {}, 'decision': 'WAIT'}

        def cross(session, actor, symbol, end, now):
            self.calls.append(('cross', actor, symbol))
            if self.failure == 'cross':
                raise ValueError('optional archive failed')
            return {'status': 'UNAVAILABLE'}

        def reasoning(brief, now):
            if self.failure == 'reasoning':
                raise ValueError('optional synthesis failed')
            return {'decision': 'WAIT', 'grants_execution_authority': False}

        def archive(session, actor, symbol, cutoff):
            self.calls.append(('archive', actor, symbol, cutoff))
            return {'status': 'UNAVAILABLE', 'decision': 'WAIT'}

        def refresh(source, symbol, client, **kwargs):
            self.calls.append(('refresh', source, symbol))
            if self.failure == 'refresh':
                raise ValueError('invalid raw snapshot')
            return {'decision': 'WAIT', 'grants_execution_authority': False}

        modules = {
            'microstructure_context': {'configured': context, 'previous_delta': lambda *a: None},
            'cross_market_context': {'configured': cross},
            'financial_reasoning': {'synthesize': reasoning},
            'reasoning_context': {'inventory': lambda *a: []},
            'hypothesis_archive': {'configured': archive},
            'microstructure': {'capture': lambda *a: None, 'project': lambda *a: None},
            'microstructure_refresh': {'allowed': lambda *a: self.refresh_allowed, 'refresh': refresh},
            'liquidity': {'analyze': lambda *a: None},
        }
        package = ModuleType(PACKAGE)
        package.__path__ = []
        registry = {PACKAGE: package}
        for name, attrs in modules.items():
            module = ModuleType(PACKAGE + '.' + name)
            module.__dict__.update(attrs)
            setattr(package, name, module)
            registry[module.__name__] = module
        self.registry = patch.dict(sys.modules, registry)
        self.registry.start()
        self.addCleanup(self.registry.stop)
        scope = dict(globals(), __package__=PACKAGE, app=self.app,
                     db=SimpleNamespace(session=session, quota=quota),
                     market_brief=SimpleNamespace(run=run, now_ms=lambda: NOW))
        exec(selected_api(), scope)
        self.client = TestClient(self.app, raise_server_exceptions=False)
        self.addCleanup(self.client.close)

    def get(self, path='/v1/market-brief?symbol=BTCUSDT', headers=HEADERS):
        return self.client.get(path, headers=headers)

    def refresh(self, body=None, headers=HEADERS):
        return self.client.post('/v1/microstructure/refresh', headers=headers,
                                json=body if body is not None else {'symbol': 'ETHUSDT', 'source': 'depth'})

    def test_auth_before_dependencies(self):
        for headers in ({}, {'Authorization': 'Bearer bad', 'X-Veto-Actor': str(ACTOR)},
                        {'Authorization': 'Bearer ' + TOKEN, 'X-Veto-Actor': 'bad'}):
            self.assertEqual(self.get(headers=headers).status_code, 404)
            self.assertEqual(self.get('/v1/hypothesis-outcome?symbol=BTCUSDT', headers).status_code, 404)
            self.assertEqual(self.refresh(headers=headers).status_code, 404)
        self.assertEqual(self.calls, [])

    def test_scope_and_payload_validation(self):
        self.assertEqual(self.get('/v1/market-brief?symbol=DOGEUSDT').status_code, 422)
        self.assertEqual(self.get('/v1/hypothesis-outcome?symbol=DOGEUSDT').status_code, 422)
        for body in ({'symbol': 'ETHUSDT', 'source': 'depth', 'actor': str(ACTOR)},
                     {'symbol': 'ETHUSDT', 'source': 'unknown'}, {'symbol': 'DOGEUSDT', 'source': 'depth'}):
            self.assertEqual(self.refresh(body).status_code, 422)
        self.assertEqual(self.calls, [])

    def test_disabled_before_quota(self):
        os.environ['VETO_MARKET_BRIEF_SOURCE_APPROVED'] = 'false'
        self.refresh_allowed = False
        self.assertEqual(self.get().status_code, 503)
        self.assertEqual(self.refresh().status_code, 503)
        self.assertEqual(self.calls, [])

    def test_quota_denied_before_provider(self):
        self.permit = False
        for response in (self.get(), self.get('/v1/hypothesis-outcome?symbol=BTCUSDT'), self.refresh()):
            self.assertEqual(response.status_code, 429)
        self.assertEqual(self.calls, [('session', ACTOR), ('quota', ACTOR, 'copilot', 30)] * 3)

    def test_live_success(self):
        response = self.get('/v1/market-brief?symbol=SOLUSDT')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()['decision'], 'WAIT')
        self.assertEqual(response.json()['financial_reasoning']['supplemental_context'], [])
        self.assertEqual(self.calls, [('session', ACTOR), ('quota', ACTOR, 'copilot', 30),
                         ('market', 'SOLUSDT'), ('micro', 'SOLUSDT'), ('cross', ACTOR, 'SOLUSDT')])

    def test_optional_micro_failure_preserves_base(self):
        self.failure = 'micro'
        response = self.get()
        self.assertEqual(response.status_code, 200)
        self.assertIsNone(response.json()['microstructure_context'])
        self.assertEqual(response.json()['decision'], 'WAIT')
        self.assertIn(('cross', ACTOR, 'BTCUSDT'), self.calls)

    def test_optional_cross_and_reasoning_failure(self):
        for name, field in (('cross', 'cross_market_context'), ('reasoning', 'financial_reasoning')):
            self.failure = name
            response = self.get()
            self.assertEqual(response.status_code, 200)
            self.assertIsNone(response.json()[field])
            self.assertEqual(response.json()['decision'], 'WAIT')

    def test_base_failure_not_success(self):
        self.failure = 'market'
        response = self.get()
        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.json()['detail'], 'MARKET_EVIDENCE_UNAVAILABLE')
        self.assertNotIn(('micro', 'BTCUSDT'), self.calls)

    def test_archive_actor_scope(self):
        response = self.get('/v1/hypothesis-outcome?symbol=ETHUSDT')
        self.assertEqual(response.status_code, 200)
        self.assertIn(('archive', ACTOR, 'ETHUSDT', NOW), self.calls)
        self.assertEqual(response.json()['status'], 'UNAVAILABLE')

    def test_refresh_success_and_failure(self):
        self.assertEqual(self.refresh().status_code, 200)
        self.assertIn(('refresh', 'depth', 'ETHUSDT'), self.calls)
        self.failure = 'refresh'
        response = self.refresh()
        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.json()['detail'], 'MICROSTRUCTURE_UNAVAILABLE')


if __name__ == '__main__':
    unittest.main()
