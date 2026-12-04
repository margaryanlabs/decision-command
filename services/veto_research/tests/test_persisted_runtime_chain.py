"""Actual UHI runtime chain; only session, SQL execution and HTTP are fakes.

Never use real credentials, network connections or a real database here.
"""
from dataclasses import replace
import json
import unittest
from unittest.mock import Mock
from uuid import UUID

from veto_research.commercial_authenticated_runtime import persisted_commercial_run
from veto_research.openrouter_execution import Dispatch, body_for, digest
from veto_research.unified_intelligence_policy import Mode, Depth, Coverage, DataScope
from veto_research.openrouter_streaming import stream_body_for
from veto_research.execution_orchestrator import StoragePermission


class RuntimeChainTests(unittest.TestCase):
    def setUp(self):
        self.actor = UUID(int=1)
        d = Dispatch(self.actor, UUID(int=2), Mode.PULSE, 'qa/model', 'qa', 128, 1, 2,
                     1000, 1, 1000000, 100000, 5000, DataScope.PUBLIC, 'a'*64)
        self.d = replace(d, export_sha256=digest(body_for(d, 'hello')))
        self.activation = dict(actor=str(self.actor), plan='FREE', source='approved_ai_free',
                               order_id=None, starts_ms=1000, ends_ms=6000, policy_revision=None)
        self.admission = dict(actor=str(self.actor), request_id=str(self.d.request_id),
            body_sha256=self.d.export_sha256, consent_until_ms=4000, endpoint_revision='b'*64,
            model_id='qa/model', provider_slug='qa', provider_name='QA', mode='pulse',
            streaming=False, prompt_price_per_million=1, completion_price_per_million=2,
            max_output=128, cap_microusd=1000, endpoint_until_ms=6000)
        self.calls = []
        self.reservation = 'ready_new'
        self.claim = True
        self.settlement = 'settled_new'
        self.conn = Mock(autocommit=False)
        self.cm = Mock()
        self.cm.__enter__ = Mock(return_value=self.conn)
        self.cm.__exit__ = Mock(return_value=False)
        self.conn.execute.side_effect = self.sql
        self.payload = dict(id='gen-qa', model='qa/model', provider='QA',
            usage=dict(cost=0.0005, prompt_tokens=10, completion_tokens=5),
            choices=[dict(finish_reason='stop',message=dict(role='assistant',content='Hi'))])
        self.client = Mock()
        self.response = Mock(status_code=200)
        self.response.iter_bytes.side_effect = lambda: iter([json.dumps(self.payload).encode()])
        self.http = Mock()
        self.http.__enter__ = Mock(return_value=self.response)
        self.http.__exit__ = Mock(return_value=False)
        self.client.stream.return_value = self.http
        flags = ('VETO_UHI_COMMERCIAL_RUNTIME_ENABLED','VETO_UHI_AUTHENTICATED_RUNTIME_ENABLED',
                 'VETO_UHI_ENTITLEMENT_READER_ENABLED','VETO_UHI_ORCHESTRATOR_ENABLED',
                 'VETO_OPENROUTER_EXECUTION_ENABLED','VETO_UHI_PERSISTED_ADMISSION_ENABLED')
        self.env = dict.fromkeys(flags,'true')
        self.env['OPENROUTER_API_KEY'] = 'synthetic-test-key'

    def sql(self, sql, args):
        name = sql.split('uhi_private.')[1].split('(')[0]
        self.calls.append((name,args))
        values = dict(read_current_ai_activation=self.activation, read_request_admission=self.admission,
                      authorize_dispatch_bound=self.reservation, grant_export_permission=True,
                      claim_dispatch=self.claim, record_dispatch=self.settlement,
                      cancel_ready_dispatch='cancelled_new', mark_uncertain='uncertain',
                      bind_generation=getattr(self,'bind_ok',True), grant_storage_permission=True,
                      record_hybrid_response=getattr(self,'storage_result','settled_new'),
                      read_hybrid_response=getattr(self,'recovered_answer',None))
        if name not in values:
            raise AssertionError('unexpected SQL: '+name)
        return Mock(fetchone=Mock(return_value=(values[name],)))

    def invoke(self, **overrides):
        args = dict(env=self.env, client=self.client, connect=lambda:self.cm, dispatch=self.d,
                    text='hello', depth=Depth.AUTO, coverage=Coverage.GAP, streaming=False,
                    clock_ms=lambda:2000, verify_actor=lambda:self.actor,
                    cancelled=lambda:False, emit=Mock())
        return persisted_commercial_run(**dict(args,**overrides))

    def mutations(self):
        return [(name,args) for name,args in self.calls if not name.startswith('read_')]

    def test_exact_chain_and_cost_settlement(self):
        result = self.invoke()
        self.assertEqual((result.state,result.answer),('GENERAL_RESPONSE','Hi'))
        self.assertEqual((result.receipt.inference_microusd,result.receipt.allocated_microusd,
                          result.receipt.charged_credits),(500,550,1))
        self.assertEqual([name for name,_ in self.mutations()],
                         ['authorize_dispatch_bound','grant_export_permission','claim_dispatch','record_dispatch'])
        self.client.stream.assert_called_once()
        body = json.loads(self.client.stream.call_args.kwargs['content'])
        self.assertEqual(digest(body),self.d.export_sha256)
        self.assertNotIn(str(self.actor),json.dumps(body))
        self.assertEqual(self.mutations()[-1][1][3:6],('gen-qa',1,550))

    def test_native_coverage_never_exports(self):
        self.assertEqual(self.invoke(coverage=Coverage.COMPLETE).state,'EXPORT_NOT_APPROVED')
        self.assertEqual(self.mutations(),[])
        self.client.stream.assert_not_called()

    def test_payload_tampering_never_reserves(self):
        self.assertEqual(self.invoke(text='changed').state,'EXPORT_NOT_APPROVED')
        self.assertEqual(self.mutations(),[])
        self.client.stream.assert_not_called()

    def test_free_limited_mode_denied(self):
        d = replace(self.d,mode=Mode.CORE)
        self.admission['mode']='core'
        self.assertEqual(self.invoke(dispatch=d).state,'EXPORT_NOT_APPROVED')
        self.assertEqual(self.mutations(),[])
        self.client.stream.assert_not_called()

    def test_definite_claim_denial_releases_ready(self):
        self.claim=False
        self.assertEqual(self.invoke().state,'DISPATCH_DENIED')
        self.assertEqual(self.mutations()[-1][0],'cancel_ready_dispatch')
        self.client.stream.assert_not_called()

    def test_replay_no_dispatch(self):
        self.reservation='replay_settled'
        self.assertEqual(self.invoke().state,'DISPATCH_REPLAY_BLOCKED')
        self.assertEqual([name for name,_ in self.mutations()],['authorize_dispatch_bound'])
        self.client.stream.assert_not_called()

    def test_wrong_provider_is_uncertain_not_retry(self):
        self.payload['provider']='Wrong'
        self.assertEqual(self.invoke().state,'RECONCILIATION_REQUIRED')
        self.assertEqual(self.mutations()[-1][0],'mark_uncertain')
        self.client.stream.assert_called_once()

    def test_over_cap_retains_reconciliation(self):
        self.payload['usage']['cost']=0.01
        self.settlement='reconciliation_required'
        self.assertEqual(self.invoke().state,'RECONCILIATION_REQUIRED')
        self.assertEqual(self.mutations()[-1][0],'record_dispatch')
        self.client.stream.assert_called_once()

    def stream_setup(self, *, text='Привет', done=True, finish='stop', usage=True):
        self.env['VETO_OPENROUTER_STREAM_ENABLED']='true'
        self.d=replace(self.d,export_sha256=digest(stream_body_for(self.d,'hello')))
        self.admission.update(body_sha256=self.d.export_sha256,streaming=True)
        self.events=[]
        self.fragments=[dict(id='gen-qa',model='qa/model',provider='QA',choices=[
            dict(index=0,delta=dict(content=text),finish_reason=None)]),
            dict(id='gen-qa',choices=[dict(index=0,delta={},finish_reason=finish)])]
        if usage:
            self.fragments.append(dict(id='gen-qa',choices=[],usage=self.payload['usage']))
        self.done=done
        def chunks():
            raw=''.join('data: '+json.dumps(p,ensure_ascii=False)+'\r\n\r\n' for p in self.fragments)
            if self.done:
                raw+='data: [DONE]\r\n\r\n'
            # Force every UTF-8 and CRLF boundary to cross network chunks.
            yield from (bytes([b]) for b in raw.encode())
        self.response.iter_bytes.side_effect=chunks

    def storage_setup(self):
        self.env['VETO_UHI_RESPONSE_STORAGE_ENABLED']='true'
        self.storage=StoragePermission(self.actor,self.d.request_id,UUID(int=3),'ru','c'*64,3500,9000)
        self.storage_allowed=True
        return dict(storage=self.storage,verify_storage=lambda p:self.storage_allowed)

    def streamed(self, **kw):
        return self.invoke(**dict(dict(streaming=True,emit=self.events.append),**kw))

    def test_stream_split_utf8_settled_once(self):
        self.stream_setup()
        result=self.streamed()
        self.assertEqual((result.state,result.answer),('GENERAL_RESPONSE','Привет'))
        self.assertEqual(result.receipt.allocated_microusd,550)
        self.assertEqual([n for n,_ in self.mutations()],['authorize_dispatch_bound','grant_export_permission',
            'claim_dispatch','bind_generation','record_dispatch'])
        self.assertEqual([e for e in self.events if e['type']=='delta'],
            [dict(type='delta',text='Привет',provisional=True)])
        self.client.stream.assert_called_once()

    def test_stream_saved_and_recovered(self):
        self.stream_setup(); kw=self.storage_setup();self.recovered_answer='Привет'
        result=self.streamed(**kw)
        self.assertEqual((result.state,result.answer),('GENERAL_RESPONSE','Привет'))
        self.assertEqual([n for n,_ in self.mutations()],['authorize_dispatch_bound','grant_export_permission',
            'grant_storage_permission','claim_dispatch','bind_generation','record_hybrid_response'])
        self.assertEqual(self.calls[-1][0],'read_hybrid_response')
        self.assertEqual(self.mutations()[-1][1][-3:],(self.storage.conversation,'ru','Привет'))
        self.client.stream.assert_called_once()

    def test_stream_storage_revoked_during_generation(self):
        self.stream_setup();kw=self.storage_setup()
        def emit(event):
            self.events.append(event)
            if event['type']=='delta':self.storage_allowed=False
        result=self.streamed(emit=emit,**kw)
        self.assertEqual(result.state,'RESPONSE_STORAGE_UNAVAILABLE')
        self.assertIsNone(result.answer);self.assertEqual(result.receipt.charged_credits,1)
        self.assertEqual(self.mutations()[-1][0],'record_dispatch')
        self.assertNotIn('record_hybrid_response',[n for n,_ in self.calls])
        self.client.stream.assert_called_once()

    def test_stream_storage_rpc_denies_text_but_settles(self):
        self.stream_setup();kw=self.storage_setup();self.storage_result='response_unavailable'
        result=self.streamed(**kw)
        self.assertEqual(result.state,'RESPONSE_STORAGE_UNAVAILABLE')
        self.assertIsNone(result.answer);self.assertEqual(result.receipt.charged_credits,1)
        self.assertEqual(self.mutations()[-1][0],'record_hybrid_response')
        self.client.stream.assert_called_once()

    def test_stream_missing_recovery_does_not_redispatch(self):
        self.stream_setup();kw=self.storage_setup()
        result=self.streamed(**kw)
        self.assertEqual(result.state,'RESPONSE_STORAGE_UNAVAILABLE')
        self.assertIsNone(result.answer);self.assertEqual(result.receipt.charged_credits,1)
        self.assertEqual(self.calls[-1][0],'read_hybrid_response')
        self.client.stream.assert_called_once()

    def test_cancel_before_claim(self):
        self.stream_setup()
        self.assertEqual(self.streamed(cancelled=lambda:True).state,'EXPORT_NOT_APPROVED')
        self.assertEqual(self.mutations(),[]);self.client.stream.assert_not_called()

    def test_cancel_after_first_delta_retains_hold(self):
        self.stream_setup()
        def emit(event):self.events.append(event)
        result=self.streamed(emit=emit,cancelled=lambda:any(e['type']=='delta' for e in self.events))
        self.assertEqual(result.state,'RECONCILIATION_REQUIRED')
        self.assertEqual(result.generation_id,'gen-qa')
        self.assertEqual(self.mutations()[-1][0],'mark_uncertain')
        self.assertNotIn('cancel_ready_dispatch',[n for n,_ in self.calls])
        self.client.stream.assert_called_once()

    def test_stream_truncated_retains_hold(self):
        self.stream_setup(done=False)
        result=self.streamed()
        self.assertEqual(result.state,'RECONCILIATION_REQUIRED')
        self.assertEqual(self.mutations()[-1][0],'mark_uncertain')
        self.client.stream.assert_called_once()

    def test_stream_failed_generation_binding_no_delta(self):
        self.stream_setup();self.bind_ok=False
        result=self.streamed()
        self.assertEqual(result.state,'RECONCILIATION_REQUIRED')
        self.assertEqual(result.generation_id,'gen-qa')
        self.assertFalse(any(e['type']=='delta' for e in self.events))
        self.assertEqual(self.mutations()[-1][0],'mark_uncertain')
        self.client.stream.assert_called_once()

    def test_stream_incomplete_answer_still_settles(self):
        self.stream_setup(finish='length')
        result=self.streamed()
        self.assertEqual(result.state,'INCOMPLETE_RESPONSE')
        self.assertIsNone(result.answer);self.assertEqual(result.receipt.charged_credits,1)
        self.assertEqual(self.mutations()[-1][0],'record_dispatch')
        self.client.stream.assert_called_once()

    def test_stream_unstorable_text_preserves_verified_receipt(self):
        self.stream_setup(text='Hello\x00world');kw=self.storage_setup()
        result=self.streamed(**kw)
        self.assertEqual(result.state,'RESPONSE_STORAGE_UNAVAILABLE')
        self.assertIsNone(result.answer);self.assertEqual(result.receipt.charged_credits,1)
        self.assertEqual(self.mutations()[-1][0],'record_dispatch')
        self.assertNotIn('record_hybrid_response',[n for n,_ in self.calls])
        self.client.stream.assert_called_once()

    def test_session_revoked_after_first_delta_suppresses_later_delivery(self):
        self.stream_setup()
        self.fragments.insert(1,dict(id='gen-qa',choices=[dict(index=0,delta=dict(content=' private'),finish_reason=None)]))
        active=True
        def emit(event):
            nonlocal active
            self.events.append(event)
            if event['type']=='delta':active=False
        result=self.streamed(emit=emit,verify_actor=lambda:self.actor if active else None)
        self.assertEqual(result.state,'SESSION_REVOKED')
        self.assertIsNone(result.answer);self.assertIsNone(result.receipt);self.assertIsNone(result.generation_id)
        self.assertEqual([e['text'] for e in self.events if e['type']=='delta'],['Привет'])
        self.assertEqual(self.mutations()[-1][0],'record_dispatch')
        self.client.stream.assert_called_once()

    def test_session_lost_before_nonstream_delivery(self):
        def chunks():
            self.revoked=True
            yield json.dumps(self.payload).encode()
        self.revoked=False
        self.response.iter_bytes.side_effect=chunks
        result=self.invoke(verify_actor=lambda:None if self.revoked else self.actor)
        self.assertEqual(result.state,'SESSION_REVOKED')
        self.assertIsNone(result.answer);self.assertIsNone(result.receipt)
        self.assertEqual(self.mutations()[-1][0],'record_dispatch')
        self.client.stream.assert_called_once()

    def test_session_verifier_failure_is_latched(self):
        self.stream_setup()
        self.fragments.insert(1,dict(id='gen-qa',choices=[dict(index=0,delta=dict(content=' hidden'),finish_reason=None)]))
        failed=False
        def owner():
            nonlocal failed
            if any(e['type']=='delta' for e in self.events) and not failed:
                failed=True
                raise OSError('session unavailable')
            return self.actor
        result=self.streamed(verify_actor=owner)
        self.assertEqual(result.state,'SESSION_REVOKED')
        self.assertEqual([e['text'] for e in self.events if e['type']=='delta'],['Привет'])
        self.assertEqual(self.mutations()[-1][0],'record_dispatch')

    def lose_commit(self, name):
        lost=False
        def commit(*args):
            nonlocal lost
            if not lost and self.calls and self.calls[-1][0]==name:
                lost=True
                raise OSError('commit acknowledgement lost')
            return False
        self.cm.__exit__.side_effect=commit

    def test_lost_reservation_commit_never_retries(self):
        self.lose_commit('authorize_dispatch_bound')
        self.assertEqual(self.invoke().state,'RECONCILIATION_REQUIRED')
        self.assertEqual([n for n,_ in self.mutations()],['authorize_dispatch_bound'])
        self.client.stream.assert_not_called()

    def test_lost_claim_commit_never_sends(self):
        self.lose_commit('claim_dispatch')
        self.assertEqual(self.invoke().state,'RECONCILIATION_REQUIRED')
        self.assertEqual([n for n,_ in self.mutations()],['authorize_dispatch_bound','grant_export_permission','claim_dispatch','mark_uncertain'])
        self.client.stream.assert_not_called()

    def test_lost_settlement_commit_never_recharges(self):
        self.lose_commit('record_dispatch')
        result=self.invoke()
        self.assertEqual(result.state,'RECONCILIATION_REQUIRED')
        self.assertIsNone(result.answer)
        self.assertEqual([n for n,_ in self.mutations()],['authorize_dispatch_bound','grant_export_permission','claim_dispatch','record_dispatch','mark_uncertain'])
        self.client.stream.assert_called_once()

    def test_lost_cancel_commit_never_retries(self):
        self.claim=False
        self.lose_commit('cancel_ready_dispatch')
        self.assertEqual(self.invoke().state,'RECONCILIATION_REQUIRED')
        self.assertEqual([n for n,_ in self.mutations()],['authorize_dispatch_bound','grant_export_permission','claim_dispatch','cancel_ready_dispatch'])
        self.client.stream.assert_not_called()
