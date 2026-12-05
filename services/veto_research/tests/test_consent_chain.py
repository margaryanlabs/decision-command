"""Consent composition with real gateway/planner/authority; synthetic I/O."""
import base64
from dataclasses import replace
import json
import unittest
from uuid import UUID
from veto_research.charts_session_authority import ORIGIN, SessionStatus
from veto_research.consent_gateway import consent_gateway
from veto_research.openrouter_execution import Dispatch, body_for, digest
from veto_research.request_consent import ConsentOffer
from veto_research.unified_intelligence_policy import Coverage, DataScope, Mode


class AuthResponse:
    status_code = 200
    headers = {'content-type': 'application/json'}

    def __init__(self, actor):
        self.actor = actor

    def __enter__(self):
        return self

    def __exit__(self, *args):
        pass

    def iter_bytes(self):
        yield json.dumps(dict(id=str(self.actor), is_anonymous=False,
                              email_confirmed_at='2026-01-01')).encode()


class ConsentChainTests(unittest.TestCase):
    def setUp(self):
        self.now = 1700000000000
        self.actor, self.session, self.request = (UUID(int=i) for i in (1, 2, 3))
        self.env = dict(VETO_UHI_CONSENT_API_ENABLED='true',
                        VETO_UHI_CHARTS_SESSION_ENABLED='true',
                        VETO_UHI_TRUSTED_PLANNER_ENABLED='true',
                        VETO_CHARTS_SUPABASE_URL=ORIGIN,
                        VETO_CHARTS_SUPABASE_PUBLISHABLE_KEY='sb_publishable_testonly123456')
        self.coverage = Coverage.GAP
        self.active = True
        self.auth_calls, self.offer_calls, self.sql_calls = [], [], []
        self.rollback = False
        self.after_write = lambda: None
        self.auth_actor = self.actor
        self.token = self.token_for(self.actor, self.session)
        d = Dispatch(self.actor, self.request, Mode.PULSE, 'vendor/model', 'vendor', 64,
                     1, 1, 1000, 1, 10000, 0, self.now+60000, DataScope.PUBLIC, '0'*64)
        self.offer = ConsentOffer(replace(d, export_sha256=digest(body_for(d, 'hello'))),
                                  'a'*64, 'Vendor')

    def token_for(self, actor, session):
        claims = dict(sub=str(actor), session_id=str(session), iss=ORIGIN+'/auth/v1',
                      aud='authenticated', role='authenticated', is_anonymous=False,
                      iat=self.now//1000-10, exp=self.now//1000+600)
        segment = base64.urlsafe_b64encode(json.dumps(claims).encode()).decode().rstrip('=')
        return 'Bearer a.'+segment+'.c'

    def stream(self, method, url, **kw):
        self.auth_calls.append((method, url, kw))
        return AuthResponse(self.auth_actor)

    def status(self, actor, session):
        return SessionStatus(actor, session, self.active, self.now+300000)

    def read_offer(self, actor, request):
        self.offer_calls.append((actor, request))
        return self.offer

    autocommit = False

    def __enter__(self):
        return self

    def __exit__(self, *args):
        self.rollback = args[0] is not None

    def execute(self, sql, args):
        self.sql_calls.append((sql, args))
        self.after_write()
        return self

    def fetchone(self):
        return (True,)

    def call(self, action='preview', **fields):
        value = dict(action=action, request_id=str(self.request))
        if action != 'revoke':
            value['text'] = 'hello'
        value.update(fields)
        return consent_gateway(env=self.env, raw=json.dumps(value).encode(), method='POST',
            content_type='application/json', origin='https://vetointelligence.com',
            allowed_origin='https://vetointelligence.com', authorization=self.token,
            auth_client=self, read_session_status=self.status, read_offer=self.read_offer,
            assess_native=lambda *a: self.coverage, connect=lambda: self,
            clock_ms=lambda: self.now, locale='en')

    def confirmation(self):
        response = self.call()
        self.assertEqual(response.body['code'], 'CONSENT_OFFER')
        self.assertNotIn('actor', response.body['offer'])
        self.assertNotIn('session', response.body['offer'])
        self.assertEqual(self.sql_calls, [])
        return dict(body_sha256=response.body['offer']['body_sha256'],
                    confirmation=response.body['confirmation'])

    def test_preview_capture_revoke(self):
        fields = self.confirmation()
        self.assertEqual(self.call('capture', **fields).body['code'], 'CONSENT_CAPTURED')
        self.assertIn('capture_request_consent', self.sql_calls[0][0])
        self.env['VETO_UHI_TRUSTED_PLANNER_ENABLED'] = 'false'
        self.assertEqual(self.call('revoke', body_sha256=fields['body_sha256']).body['code'],
                         'CONSENT_REVOKED')
        self.assertIn('revoke_request_consent', self.sql_calls[1][0])
        self.assertTrue(all(m == 'GET' and u == ORIGIN+'/auth/v1/user' and
                            kw['headers']['Authorization'] == self.token and
                            kw['follow_redirects'] is False for m, u, kw in self.auth_calls))

    def test_native_complete_skips_offer(self):
        self.coverage = Coverage.COMPLETE
        self.assertEqual(self.call().status, 403)
        self.assertEqual(self.offer_calls, [])
        self.assertEqual(self.sql_calls, [])

    def test_foreign_actor_denied(self):
        self.auth_actor = UUID(int=9)
        self.assertEqual(self.call().status, 401)
        self.assertEqual(self.offer_calls, [])

    def test_confirmation_from_other_session_denied(self):
        fields = self.confirmation()
        self.session = UUID(int=9)
        self.token = self.token_for(self.actor, self.session)
        self.assertEqual(self.call('capture', **fields).status, 403)
        self.assertEqual(self.sql_calls, [])

    def test_changed_provider_revision_denied(self):
        fields = self.confirmation()
        self.offer = replace(self.offer, endpoint_revision='b'*64)
        self.assertEqual(self.call('capture', **fields).status, 403)
        self.assertEqual(self.sql_calls, [])

    def test_revocation_inside_capture_requests_rollback(self):
        fields = self.confirmation()
        self.after_write = lambda: setattr(self, 'active', False)
        self.assertEqual(self.call('capture', **fields).body['code'], 'RECONCILIATION_REQUIRED')
        self.assertTrue(self.rollback)
        self.assertEqual(len(self.sql_calls), 1)

    def test_private_text_never_loads_quote(self):
        self.assertEqual(self.call(text='my private portfolio balance').status, 403)
        self.assertEqual(self.offer_calls, [])
        self.assertEqual(self.sql_calls, [])


if __name__ == '__main__':
    unittest.main()
