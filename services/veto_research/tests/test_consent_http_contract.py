import json
import unittest
from uuid import UUID
from veto_research.consent_http_contract import parse_consent_request


class ContractTests(unittest.TestCase):
    def setUp(self):
        self.request = str(UUID(int=1))
        self.value = {'action': 'preview', 'request_id': self.request, 'text': 'Привет'}
        self.headers = dict(method='POST', content_type='application/json',
                            origin='https://vetointelligence.com',
                            allowed_origin='https://vetointelligence.com',
                            authorization='Bearer a.b.c')

    def parse(self, value=None, raw=None, **headers):
        return parse_consent_request(raw=raw if raw is not None else json.dumps(
            self.value if value is None else value).encode(), **(self.headers | headers))

    def test_preview(self):
        self.assertEqual(self.parse()['text'], 'Привет')
        self.assertEqual(self.parse()['request'], UUID(int=1))

    def test_capture(self):
        v = self.value | {'action': 'capture', 'body_sha256': 'a'*64, 'confirmation': 'b'*64}
        self.assertEqual(self.parse(v)['confirmation'], 'b'*64)

    def test_revoke(self):
        v = {'action': 'revoke', 'request_id': self.request, 'body_sha256': 'a'*64}
        self.assertIsNone(self.parse(v)['text'])

    def test_cross_origin(self):
        for origin in (None, 'null', 'https://evil.com', 'https://vetointelligence.com.evil.com'):
            with self.assertRaises(ValueError): self.parse(origin=origin)

    def test_auth(self):
        for authorization in (None, 'Bearer abc', 'Bearer a.b.c\n', 'Basic abc'):
            with self.assertRaises(ValueError): self.parse(authorization=authorization)

    def test_method_and_content(self):
        for h in ({'method':'GET'}, {'content_type':'text/plain'}, {'content_encoding':'gzip'}):
            with self.assertRaises(ValueError): self.parse(**h)

    def test_unknown_keys(self):
        for k in ('actor', 'provider', 'cap_microusd', 'session'):
            with self.assertRaises(ValueError): self.parse(self.value | {k:'x'})

    def test_duplicates(self):
        raw = json.dumps(self.value).encode()[:-1] + b',"text":"hi"}'
        with self.assertRaises(ValueError): self.parse(raw=raw)

    def test_bounds(self):
        for raw in (b'', b'x'*8193, b'\xff', b'['*4000 + b']'*4000):
            with self.assertRaises(ValueError): self.parse(raw=raw)

    def test_content_length(self):
        raw = json.dumps(self.value).encode()
        self.assertEqual(self.parse(raw=raw, content_length=str(len(raw)))['action'], 'preview')
        for size in ('0', '-1', '999999', str(len(raw)+1)):
            with self.assertRaises(ValueError): self.parse(raw=raw, content_length=size)

    def test_invalid_uuid_and_text(self):
        for v in ({'request_id':str(UUID(int=0))}, {'request_id':123}, {'text':' '},
                  {'text':'x'*1601}, {'text':'a\x00'}, {'text':'\ud800'}):
            with self.assertRaises(ValueError): self.parse(self.value | v)

    def test_bad_confirmation(self):
        v = self.value | {'action':'capture', 'body_sha256':'a'*64, 'confirmation':'B'*64}
        with self.assertRaises(ValueError): self.parse(v)


if __name__ == '__main__':
    unittest.main()
