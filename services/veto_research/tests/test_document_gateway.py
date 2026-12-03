import asyncio
from contextlib import contextmanager
from types import SimpleNamespace
import unittest
import zlib
from uuid import UUID

from fastapi import FastAPI, HTTPException, Request
from fastapi.testclient import TestClient
from starlette.datastructures import Headers

from veto_research.document_gateway import receive_document, _SLOTS
from test_png_stream import image

ACTOR = UUID('11111111-1111-4111-8111-111111111111')
CSV = b'metric,value,unit,period_end\nREVENUE,12.50,USD,2025-12-31\n'
HEADERS = {'Content-Type': 'text/csv', 'X-Veto-Document-Consent': 'true'}


class GatewayTests(unittest.TestCase):
    def setUp(self):
        self.env = {'VETO_RESEARCH_DOCUMENT_INTAKE_ENABLED': 'true',
                    'VETO_RESEARCH_DOCUMENT_OPERATOR_IDS': str(ACTOR)}
        self.calls = []
        self.permitted = True
        self.db_failure = False
        self.app = FastAPI()

        @self.app.post('/document')
        async def endpoint(request: Request):
            return await receive_document(request, ACTOR, session=self.session,
                                          quota=self.quota, env=self.env)
        self.client = TestClient(self.app)
        self.addCleanup(self.client.close)

    @contextmanager
    def session(self, actor):
        if self.db_failure:
            raise RuntimeError('private database failure')
        self.calls.append(('session', actor))
        yield None

    def quota(self, conn, actor, action, limit):
        self.calls.append(('quota', actor, action, limit))
        return self.permitted

    def post(self, body=CSV, headers=HEADERS, path='/document'):
        return self.client.post(path, content=body, headers=headers)

    def test_valid_csv_no_store_and_actor_quota(self):
        r = self.post()
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.headers['cache-control'], 'no-store')
        self.assertEqual(r.json()['facts'][0]['value_decimal'], '12.50')
        self.assertEqual(r.json()['verification'], 'UNVERIFIED_CONTENT')
        self.assertEqual(self.calls, [('session', ACTOR), ('quota', ACTOR, 'research', 8)])

    def test_disabled_and_wrong_actor_before_quota(self):
        self.env['VETO_RESEARCH_DOCUMENT_INTAKE_ENABLED'] = 'false'
        self.assertEqual(self.post().status_code, 404)
        self.env['VETO_RESEARCH_DOCUMENT_INTAKE_ENABLED'] = 'true'
        self.env['VETO_RESEARCH_DOCUMENT_OPERATOR_IDS'] = ''
        self.assertEqual(self.post().status_code, 404)
        self.assertEqual(self.calls, [])

    def test_consent_format_encoding_query_and_size_before_quota(self):
        self.assertEqual(self.post(headers={'Content-Type': 'text/csv'}).status_code, 400)
        self.assertEqual(self.post(path='/document?actor=other').status_code, 400)
        self.assertEqual(self.post(headers={**HEADERS, 'Content-Type': 'application/pdf'}).status_code, 415)
        self.assertEqual(self.post(headers={**HEADERS, 'Content-Encoding': 'gzip'}).status_code, 415)
        self.assertEqual(self.post(b'x' * 65537).status_code, 413)
        self.assertEqual(self.calls, [])

    def test_quota_database_failure_invalid_content_and_slot_release(self):
        self.permitted = False
        self.assertEqual(self.post().status_code, 429)
        self.permitted = True
        self.db_failure = True
        r = self.post()
        self.assertEqual(r.status_code, 503)
        self.assertNotIn('private database', r.text)
        self.db_failure = False
        self.assertEqual(self.post(b'not a financial document').status_code, 422)
        self.assertEqual(self.post().status_code, 200)

    def test_concurrency_rejects_before_quota(self):
        self.assertTrue(_SLOTS.acquire(False))
        self.assertTrue(_SLOTS.acquire(False))
        try:
            self.assertEqual(self.post().status_code, 429)
            self.assertEqual(self.calls, [])
        finally:
            _SLOTS.release()
            _SLOTS.release()

    def test_stream_length_checks_not_just_header(self):
        async def invoke(chunks, declared):
            async def stream():
                for chunk in chunks:
                    yield chunk
            req = SimpleNamespace(url=SimpleNamespace(query=''),
                                  headers=Headers({**HEADERS, 'content-length': str(declared)}), stream=stream)
            return await receive_document(req, ACTOR, session=self.session, quota=self.quota, env=self.env)
        for chunks, declared, code in [([b'ab', b'cd'], 3, 413), ([b'a'], 2, 400)]:
            with self.assertRaises(HTTPException) as cm:
                asyncio.run(invoke(chunks, declared))
            self.assertEqual(cm.exception.status_code, code)


    def test_png_scanlines_validated_without_semantic_claim(self):
        headers = {**HEADERS, 'Content-Type': 'image/png'}
        raw = image(1, 1, zlib.compress(bytes(4)))
        r = self.post(raw, headers=headers)
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.headers['cache-control'], 'no-store')
        self.assertEqual(r.headers['x-content-type-options'], 'nosniff')
        receipt = r.json()
        self.assertEqual(receipt['state'], 'SCANLINES_VALIDATED')
        self.assertEqual(receipt['verification'], 'UNVERIFIED_CONTENT')
        self.assertEqual(receipt['archive_state'], 'NOT_PERSISTED')
        self.assertEqual(receipt['facts'], [])
        self.assertFalse(receipt['pixels_decoded'])
        self.assertFalse(receipt['content_analyzed'])
        self.assertFalse(receipt['authorizes_trade'])
        self.assertEqual(self.calls, [('session', ACTOR), ('quota', ACTOR, 'research', 8)])

    def test_png_bad_stream_rejected_and_slot_released(self):
        headers = {**HEADERS, 'Content-Type': 'image/png'}
        valid = zlib.compress(bytes(4))
        for data in (b'not zlib', valid[:-1], valid + valid, zlib.compress(bytes(5)),
                     zlib.compress(b'\x05\0\0\0')):
            r = self.post(image(1, 1, data), headers=headers)
            self.assertEqual(r.status_code, 422)
            self.assertEqual(r.json()['detail'], 'DOCUMENT_INVALID')
        self.assertEqual(self.post(image(1, 1, valid), headers=headers).status_code, 200)

    def test_png_disabled_and_no_consent_before_quota(self):
        headers = {**HEADERS, 'Content-Type': 'image/png'}
        raw = image(1, 1, zlib.compress(bytes(4)))
        self.env['VETO_RESEARCH_DOCUMENT_INTAKE_ENABLED'] = 'false'
        self.assertEqual(self.post(raw, headers=headers).status_code, 404)
        self.env['VETO_RESEARCH_DOCUMENT_INTAKE_ENABLED'] = 'true'
        self.assertEqual(self.post(raw, headers={'Content-Type': 'image/png'}).status_code, 400)
        self.assertEqual(self.calls, [])
