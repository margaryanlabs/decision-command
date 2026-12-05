"""Real gateway/runtime with synthetic session, SQL and HTTP boundaries."""
from dataclasses import replace
import json
import unittest
from unittest.mock import Mock
from uuid import UUID

import test_persisted_runtime_chain as fixture
from veto_research.commercial_api_gateway import commercial_api, SessionIdentity, PreparedTurn
from veto_research.unified_intelligence_policy import Coverage, Depth


class GatewayTests(unittest.TestCase):
    def setUp(self):
        self.f = fixture.RuntimeChainTests()
        self.f.setUp()
        self.f.env['VETO_UHI_COMMERCIAL_API_ENABLED'] = 'true'
        self.session = SessionIdentity(self.f.actor, UUID(int=99), 6000)
        self.verify = Mock(side_effect=lambda: self.session)
        self.prepare = Mock(return_value=PreparedTurn(self.f.d, Depth.AUTO, Coverage.GAP))
        self.raw = json.dumps({'request_id':str(self.f.d.request_id), 'text':'hello', 'locale':'ru'}).encode()

    def invoke(self, **kw):
        args = dict(env=self.f.env, raw=self.raw, content_type='application/json',
                    verify_session=self.verify, prepare_turn=self.prepare, client=self.f.client,
                    connect=lambda:self.f.cm, clock_ms=lambda:2000, cancelled=lambda:False)
        return commercial_api(**dict(args, **kw))

    def no_execution(self):
        self.assertEqual(self.f.mutations(), [])
        self.f.client.stream.assert_not_called()

    def test_disabled(self):
        self.assertEqual(self.invoke(env={}).status, 404)
        self.verify.assert_not_called(); self.prepare.assert_not_called(); self.no_execution()

    def test_exact_runtime_delivery(self):
        reply = self.invoke()
        self.assertEqual(reply.status, 200)
        self.assertEqual(reply.body, {'version':'uhi-commercial-api-v1','code':'GENERAL_RESPONSE','answer':'Hi'})
        self.assertEqual(reply.headers()['Cache-Control'], 'private, no-store')
        self.prepare.assert_called_once_with(self.f.actor, self.f.d.request_id, 'hello', 'ru')
        self.assertEqual(self.f.mutations()[-1][0], 'record_dispatch')
        self.f.client.stream.assert_called_once()

    def test_bad_media_type(self):
        self.assertEqual(self.invoke(content_type='text/plain').status,415)
        self.verify.assert_not_called(); self.no_execution()

    def test_malformed_duplicate_and_privileged_fields(self):
        for raw in (b'{', b'[]', b'\xff', b' '*8193,
                    self.raw.replace(b'"text":',b'"text":"forged", "text":'),
                    self.raw[:-1]+b',"actor":"forged"}', self.raw[:-1]+b',"cap_microusd":1}',
                    self.raw.replace(b'hello',b'\\ud800')):
            self.assertEqual(self.invoke(raw=raw).status,400)
        self.verify.assert_not_called(); self.prepare.assert_not_called(); self.no_execution()

    def test_missing_or_expired_session(self):
        self.session=None
        self.assertEqual(self.invoke().status,401)
        self.session=SessionIdentity(self.f.actor,UUID(int=99),2000)
        self.assertEqual(self.invoke().status,401)
        self.prepare.assert_not_called(); self.no_execution()

    def test_auth_failure_no_raw_exception(self):
        self.verify.side_effect=OSError('secret auth backend failure')
        result=self.invoke()
        self.assertEqual((result.status,result.body['code']),(503,'AUTH_UNAVAILABLE'))
        self.assertNotIn('secret',json.dumps(result.body)); self.no_execution()

    def test_native_coverage_stays_native(self):
        self.prepare.return_value=PreparedTurn(self.f.d,Depth.AUTO,Coverage.COMPLETE)
        self.assertEqual(self.invoke().body['code'],'NATIVE_REQUIRED')
        self.no_execution()

    def test_server_plan_wrong_owner_request_or_body(self):
        for d in (replace(self.f.d,actor=UUID(int=7)),replace(self.f.d,request_id=UUID(int=7)),
                  replace(self.f.d,export_sha256='c'*64)):
            self.prepare.return_value=PreparedTurn(d,Depth.AUTO,Coverage.GAP)
            self.assertEqual(self.invoke().status,403)
        self.no_execution()

    def test_same_actor_different_session_before_runtime(self):
        def prepare(*args):
            self.session=replace(self.session,session=UUID(int=100))
            return PreparedTurn(self.f.d,Depth.AUTO,Coverage.GAP)
        self.prepare.side_effect=prepare
        self.assertEqual(self.invoke().body['code'],'SESSION_REVOKED')
        self.no_execution()

    def test_same_actor_different_session_after_claim(self):
        def chunks():
            self.session=replace(self.session,session=UUID(int=100))
            yield json.dumps(self.f.payload).encode()
        self.f.response.iter_bytes.side_effect=chunks
        result=self.invoke()
        self.assertEqual((result.status,result.body['code']),(401,'SESSION_REVOKED'))
        self.assertNotIn('answer',result.body)
        self.assertEqual(self.f.mutations()[-1][0],'record_dispatch')
        self.f.client.stream.assert_called_once()

    def test_lost_commit_no_retry_or_receipt_leak(self):
        self.f.lose_commit('record_dispatch')
        result=self.invoke()
        self.assertEqual((result.status,result.body['code']),(409,'RECONCILIATION_REQUIRED'))
        self.assertEqual(set(result.body),{'version','code'})
        self.f.client.stream.assert_called_once()

    def test_replayed_request_no_external_call(self):
        self.f.reservation='replay_settled'
        self.assertEqual(self.invoke().body['code'],'DISPATCH_REPLAY_BLOCKED')
        self.f.client.stream.assert_not_called()

    def test_switch_disabled_before_runtime(self):
        def prepare(*args):
            self.f.env['VETO_UHI_COMMERCIAL_API_ENABLED']='false'
            return PreparedTurn(self.f.d,Depth.AUTO,Coverage.GAP)
        self.prepare.side_effect=prepare
        self.assertEqual(self.invoke().status,404)
        self.no_execution()

    def test_switch_disabled_after_claim_requires_reconciliation(self):
        def chunks():
            self.f.env['VETO_UHI_COMMERCIAL_API_ENABLED']='false'
            yield json.dumps(self.f.payload).encode()
        self.f.response.iter_bytes.side_effect=chunks
        result=self.invoke()
        self.assertEqual((result.status,result.body['code']),(409,'RECONCILIATION_REQUIRED'))
        self.assertNotIn('answer',result.body)
        self.assertEqual(self.f.mutations()[-1][0],'record_dispatch')
        self.f.client.stream.assert_called_once()
