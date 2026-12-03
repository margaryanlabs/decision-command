import asyncio
import struct
import zlib
from contextlib import contextmanager
from types import SimpleNamespace
import unittest
from uuid import UUID

from fastapi import FastAPI, HTTPException, Request
from fastapi.testclient import TestClient
from starlette.datastructures import Headers

from veto_research.document_gateway import receive_document, _SLOTS
from veto_research.document_intake import PNG_SIGNATURE
from test_document_intake import chunk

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

    def test_png_gateway_validates_stream_without_claiming_image_analysis(self):
        header = chunk(b'IHDR', struct.pack('>IIBBBBB', 1, 1, 8, 2, 0, 0, 0))
        def png(data):
            return PNG_SIGNATURE + header + chunk(b'IDAT', data) + chunk(b'IEND', b'')
        headers = {**HEADERS, 'Content-Type': 'image/png'}
        for invalid in (b'not-zlib', zlib.compress(bytes(5)), zlib.compress(b'\x05\0\0\0')):
            self.assertEqual(self.post(png(invalid), headers=headers).status_code, 422)
        r = self.post(png(zlib.compress(bytes(4))), headers=headers)
        self.assertEqual(r.status_code, 200)
        body = r.json()
        self.assertEqual(body['state'], 'SCANLINES_VALIDATED')
        self.assertEqual(body['verification'], 'UNVERIFIED_CONTENT')
        self.assertEqual(body['facts'], [])
        self.assertFalse(body['pixels_decoded'])
        self.assertFalse(body['content_analyzed'])
        self.assertFalse(body['authorizes_trade'])
        self.assertEqual(r.headers['cache-control'], 'no-store')
        self.assertEqual(self.calls.count(('quota', ACTOR, 'research', 8)), 4)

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
