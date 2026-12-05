"""Actual session verifier, planner and runtime with synthetic external boundaries."""
from base64 import urlsafe_b64encode
from dataclasses import replace
import json
import unittest
from unittest.mock import Mock
from uuid import UUID

import test_persisted_runtime_chain as fixture
from veto_research.charts_session_authority import ORIGIN, SessionStatus, verify_charts_session
from veto_research.commercial_api_gateway import SessionIdentity
from veto_research.trusted_request_planner import charts_commercial_api, prepare_public_turn
from veto_research.unified_intelligence_policy import Coverage, DataScope, Mode


def token(claims):
    encode=lambda value:urlsafe_b64encode(json.dumps(value).encode()).decode().rstrip('=')
    return 'Bearer '+encode({'alg':'RS256'})+'.'+encode(claims)+'.synthetic_signature'


class IdentityPlannerTests(unittest.TestCase):
    def setUp(self):
        self.f=fixture.RuntimeChainTests(); self.f.setUp()
        self.f.env.update(VETO_UHI_COMMERCIAL_API_ENABLED='true',VETO_UHI_CHARTS_SESSION_ENABLED='true',
            VETO_UHI_TRUSTED_PLANNER_ENABLED='true',VETO_CHARTS_SUPABASE_URL=ORIGIN,
            VETO_CHARTS_SUPABASE_PUBLISHABLE_KEY='sb_publishable_synthetic_test_key')
        self.actor=self.f.actor; self.session=UUID(int=99)
        self.claims=dict(sub=str(self.actor),session_id=str(self.session),iss=ORIGIN+'/auth/v1',
            role='authenticated',aud='authenticated',is_anonymous=False,iat=1,exp=7)
        self.user=dict(id=str(self.actor),is_anonymous=False,email_confirmed_at='2026-01-01T00:00:00Z')
        self.status=SessionStatus(self.actor,self.session,True,6000)
        self.lookup=Mock(side_effect=lambda a,s:self.status)
        self.auth=Mock(); self.response=Mock(status_code=200,headers={'content-type':'application/json'})
        self.response.iter_bytes.side_effect=lambda:iter([json.dumps(self.user).encode()])
        self.http=Mock(); self.http.__enter__=Mock(return_value=self.response); self.http.__exit__=Mock(return_value=False)
        self.auth.stream.return_value=self.http
        self.assess=Mock(return_value=Coverage.GAP); self.quote=Mock(return_value=self.f.d)

    def verify(self, **kw):
        args=dict(env=self.f.env,authorization=token(self.claims),client=self.auth,
            read_session_status=self.lookup,clock_ms=lambda:2000)
        return verify_charts_session(**dict(args,**kw))

    def prepare(self, **kw):
        args=dict(env=self.f.env,actor=self.actor,request=self.f.d.request_id,text='hello',locale='en',
            assess_native=self.assess,read_quote=self.quote,clock_ms=lambda:2000)
        return prepare_public_turn(**dict(args,**kw))

    def api(self, **kw):
        args=dict(env=self.f.env,raw=json.dumps(dict(request_id=str(self.f.d.request_id),text='hello',locale='en')).encode(),
            content_type='application/json',authorization=token(self.claims),auth_client=self.auth,model_client=self.f.client,
            connect=lambda:self.f.cm,read_session_status=self.lookup,assess_native=self.assess,read_quote=self.quote,
            clock_ms=lambda:2000,cancelled=lambda:False)
        return charts_commercial_api(**dict(args,**kw))

    def test_remote_auth_then_session_and_exact_token(self):
        identity=self.verify()
        self.assertEqual(identity,SessionIdentity(self.actor,self.session,6000))
        self.lookup.assert_called_once_with(self.actor,self.session)
        args=self.auth.stream.call_args
        self.assertEqual(args.args,('GET',ORIGIN+'/auth/v1/user'))
        self.assertEqual(args.kwargs['headers']['Authorization'],token(self.claims))
        self.assertFalse(args.kwargs['follow_redirects'])

    def test_unsigned_or_rejected_token_no_session_lookup(self):
        self.assertIsNone(self.verify(authorization='Bearer fake'))
        self.response.status_code=401
        self.assertIsNone(self.verify()); self.lookup.assert_not_called()

    def test_wrong_project_never_sends_bearer(self):
        self.f.env['VETO_CHARTS_SUPABASE_URL']='https://other.supabase.co'
        with self.assertRaisesRegex(RuntimeError,'AUTH_UNAVAILABLE'):self.verify()
        self.auth.stream.assert_not_called()

    def test_claim_and_user_binding(self):
        original=dict(self.claims)
        for patch in (dict(iss='https://other'),dict(role='service_role'),dict(aud='anon'),dict(is_anonymous=True),
                      dict(sub=str(UUID(int=7))),dict(exp=True),dict(exp=2),dict(iat=3),dict(session_id='bad')):
            self.claims=dict(original,**patch); self.assertIsNone(self.verify())
        self.claims=original; self.user['is_anonymous']=True; self.assertIsNone(self.verify())
        self.lookup.assert_not_called()

    def test_revoked_or_expired_session_denied_even_with_valid_token(self):
        original=self.status
        for status in (None,replace(original,active=False),replace(original,valid_until_ms=2000),
                       replace(original,actor=UUID(int=7)),replace(original,session=UUID(int=7))):
            self.status=status;self.assertIsNone(self.verify())

    def test_auth_response_bounded_and_generic_error(self):
        self.response.iter_bytes.side_effect=lambda:iter([b'x'*16385])
        with self.assertRaisesRegex(RuntimeError,'^AUTH_UNAVAILABLE$'):self.verify()
        self.lookup.assert_not_called()

    def test_session_authority_error_fail_closed(self):
        self.lookup.side_effect=OSError('secret database details')
        with self.assertRaisesRegex(RuntimeError,'^AUTH_UNAVAILABLE$'):self.verify()

    def test_native_coverage_never_requests_quote(self):
        for coverage in (Coverage.COMPLETE,Coverage.PARTIAL,Coverage.UNAVAILABLE):
            self.assess.return_value=coverage
            self.assertEqual(self.prepare().coverage,coverage)
        self.quote.assert_not_called()

    def test_financial_or_unknown_text_never_exported(self):
        for text in ('analyze BTCUSDT','hello my account is 123','what is inflation','почему','hello\nsecret'):
            self.assertIsNone(self.prepare(text=text))
        self.assess.assert_not_called();self.quote.assert_not_called()

    def test_exact_quote_and_scope(self):
        original=self.f.d
        self.assertEqual(self.prepare().dispatch,original)
        for d in (replace(original,actor=UUID(int=7)),replace(original,request_id=UUID(int=7)),
                  replace(original,scope=DataScope.PRIVATE),replace(original,mode=Mode.CORE),
                  replace(original,expires_ms=2000),replace(original,export_sha256='d'*64)):
            self.quote.return_value=d; self.assertIsNone(self.prepare())

    def test_composed_runtime_without_bearer_export(self):
        reply=self.api();self.assertEqual((reply.status,reply.body['answer']),(200,'Hi'))
        self.f.client.stream.assert_called_once()
        self.assertNotIn(token(self.claims),str(self.f.client.stream.call_args))
        self.assertGreater(self.lookup.call_count,1)
        self.quote.assert_called_once_with(self.actor,self.f.d.request_id)

    def test_revocation_before_final_delivery(self):
        def chunks():
            self.status=replace(self.status,active=False)
            yield json.dumps(self.f.payload).encode()
        self.f.response.iter_bytes.side_effect=chunks
        reply=self.api();self.assertEqual((reply.status,reply.body['code']),(401,'SESSION_REVOKED'))
        self.assertNotIn('answer',reply.body); self.f.client.stream.assert_called_once()
        self.assertEqual(self.f.mutations()[-1][0],'record_dispatch')

    def test_default_off_and_separate_clients(self):
        self.assertEqual(self.api(env={}).status,404)
        self.assertEqual(self.api(model_client=self.auth).status,503)
        self.auth.stream.assert_not_called();self.f.client.stream.assert_not_called()
