"""Isolated orchestration tests; HTTP, database and accounting seams mocked."""
from dataclasses import dataclass
import hashlib
import importlib.util
import json
from pathlib import Path
import sys
from types import ModuleType
import unittest
from unittest.mock import Mock, patch
from uuid import UUID


def digest(v):
    return hashlib.sha256(json.dumps(v, sort_keys=True).encode()).hexdigest()


@dataclass(frozen=True)
class Dispatch:
    actor: UUID = UUID(int=1)
    request_id: UUID = UUID(int=2)
    model_id: str = 'vendor/model'
    expires_ms: int = 2000
    export_sha256: str = digest({'text':'hello'})
    reserved_credits: int = 2
    cap_microusd: int = 2000
    funded_microusd: int = 50000000
    funding_fee_microusd: int = 0


@dataclass(frozen=True)
class Receipt:
    generation_id: str
    model_id: str
    provider: str
    inference_microusd: int
    allocated_microusd: int
    charged_credits: int
    sha256: str


@dataclass
class Result:
    state: str
    answer: str | None = None
    generation_id: str | None = None
    receipt: Receipt | None = None


def load():
    pkg = ModuleType('uhi_orch_fixture'); pkg.__path__=[]
    mods = {pkg.__name__:pkg}
    for name, attrs in {
        'dispatch_store': {'Binding':Mock(), 'DispatchStore':Mock()},
        'openrouter_execution': {'Dispatch':Dispatch,'Receipt':Receipt,'Result':Result,
            'body_for':lambda d,t:{'text':t},'digest':digest,'execute':Mock()},
        'openrouter_streaming': {'stream_body_for':lambda d,t:{'text':t},'execute_stream':Mock()},
        'openrouter_reconciliation': {'authorization_digest':lambda d:'dispatch'},
        'commercial_economy': {'allocated_external_cost':lambda n,**kw:n,'credits_for_cost':lambda n:(n+999)//1000},
    }.items():
        m=ModuleType(pkg.__name__+'.'+name); m.__dict__.update(attrs); mods[m.__name__]=m
    name=pkg.__name__+'.execution_orchestrator'
    spec=importlib.util.spec_from_file_location(name,Path(__file__).resolve().parent.parent/'veto_research'/'execution_orchestrator.py')
    m=importlib.util.module_from_spec(spec);mods[name]=m
    with patch.dict(sys.modules,mods):spec.loader.exec_module(m)
    return m


class OrchestratorTests(unittest.TestCase):
    def setUp(self):
        self.m=load(); self.d=Dispatch(); self.a=self.m.Approval(self.d,'Vendor',True,False,1900,'vc_pro_monthly_12345678-1234-4123-8123-123456789abc','a'*64)
        self.m.Binding.return_value.body=self.d.export_sha256
        self.store=self.m.DispatchStore.return_value
        self.store.authorize.return_value='ready_new';self.store.claim.return_value=True
        self.store.grant_export.return_value=True
        self.store.cancel_ready.return_value='cancelled_new';self.store.record.return_value='settled_new'
        self.check=Mock(return_value=True)
        self.env={'VETO_UHI_ORCHESTRATOR_ENABLED':'true','VETO_OPENROUTER_EXECUTION_ENABLED':'true','OPENROUTER_API_KEY':'fixture'}
    def run_attempt(self,**kw):
        args=dict(env=self.env,client=Mock(),connect=Mock(),approval=self.a,text='hello',clock_ms=lambda:1000,
            revalidate=self.check,cancelled=lambda:False,emit=Mock());args.update(kw)
        module=ModuleType('uhi_orch_fixture.hybrid_response_store')
        module.HybridResponseStore=Mock(return_value=getattr(self,'response',None))
        with patch.dict(sys.modules,{module.__name__:module}):
            return self.m.run(**args)
    def test_paid_term_required_before_reservation(self):
        self.a=self.m.Approval(self.d,'Vendor',True,False,1900)
        self.assertEqual(self.run_attempt().state,'EXPORT_NOT_APPROVED')
        self.store.authorize.assert_not_called()

    def test_export_grant_denied_never_executes(self):
        self.store.grant_export.return_value=False
        self.assertEqual(self.run_attempt().state,'DISPATCH_DENIED')
        self.store.cancel_ready.assert_called_once()
        self.store.claim.assert_not_called()
        self.m.execute.assert_not_called()

    def test_export_grant_ack_lost_releases_before_claim(self):
        self.store.grant_export.side_effect=OSError('grant acknowledgement lost')
        self.assertEqual(self.run_attempt().state,'DISPATCH_DENIED')
        self.store.cancel_ready.assert_called_once()
        self.m.execute.assert_not_called()

    def test_definitive_claim_denial_releases_ready(self):
        self.store.claim.return_value=False
        def transport(**kw):
            self.assertFalse(kw['claim'](self.d,self.d.export_sha256))
            return Result('DISPATCH_DENIED')
        self.m.execute.side_effect=transport
        self.assertEqual(self.run_attempt().state,'DISPATCH_DENIED')
        self.store.cancel_ready.assert_called_once()
        self.store.uncertain.assert_not_called()

    def test_storage_grant_denied_never_executes(self):
        args=self.storage_args();self.response.grant.return_value=False
        self.assertEqual(self.run_attempt(**args).state,'DISPATCH_DENIED')
        self.store.grant_export.assert_called_once()
        self.store.cancel_ready.assert_called_once()
        self.m.execute.assert_not_called()

    def test_storage_db_denial_preserves_confirmed_receipt(self):
        args=self.storage_args();self.response.record.return_value='response_unavailable'
        self.m.execute.side_effect=self.completed
        r=self.run_attempt(**args)
        self.assertEqual(r.state,'RESPONSE_STORAGE_UNAVAILABLE')
        self.assertIsNone(r.answer);self.assertIsNotNone(r.receipt)
        self.store.record.assert_not_called();self.store.uncertain.assert_not_called()
        self.m.execute.assert_called_once()

    def test_final_read_revoked_suppresses_answer(self):
        args=self.storage_args();self.response.recover.return_value=None
        self.m.execute.side_effect=self.completed
        r=self.run_attempt(**args)
        self.assertEqual(r.state,'RESPONSE_STORAGE_UNAVAILABLE')
        self.assertIsNone(r.answer);self.assertIsNotNone(r.receipt)
        self.response.recover.assert_called_once()
        self.store.uncertain.assert_not_called()

    def test_grant_sequence_precedes_claim(self):
        args=self.storage_args();trace=Mock()
        trace.attach_mock(self.store,'dispatch');trace.attach_mock(self.response,'storage')
        self.m.execute.side_effect=self.completed
        self.assertEqual(self.run_attempt(**args).state,'GENERAL_RESPONSE')
        names=[c[0] for c in trace.mock_calls]
        self.assertEqual(names,['dispatch.authorize','dispatch.grant_export','storage.grant',
                                'dispatch.claim','storage.record','storage.recover'])

    def test_disabled(self):
        self.assertEqual(self.run_attempt(env={}).state,'DISABLED');self.store.authorize.assert_not_called()
    def test_replay_no_execution(self):
        self.store.authorize.return_value='replay_claimed'
        self.assertEqual(self.run_attempt().state,'DISPATCH_REPLAY_BLOCKED');self.m.execute.assert_not_called()
    def test_revocation_before_claim_releases_ready(self):
        self.check.side_effect=[True,True,False]
        def transport(**kw):
            self.assertFalse(kw['claim'](self.d,self.d.export_sha256));return Result('DISPATCH_DENIED')
        self.m.execute.side_effect=transport
        self.assertEqual(self.run_attempt().state,'DISPATCH_DENIED');self.store.cancel_ready.assert_called_once();self.store.claim.assert_not_called()
    def test_preclaim_transport_exception_releases_ready(self):
        self.m.execute.side_effect=OSError("transport setup")
        self.assertEqual(self.run_attempt().state,'DISPATCH_DENIED')
        self.store.cancel_ready.assert_called_once()
        self.store.claim.assert_not_called()
        self.store.uncertain.assert_not_called()
        self.m.execute.assert_called_once()

    def test_preclaim_revalidation_exception_releases_ready(self):
        self.check.side_effect=[True, True, OSError("consent read failed")]
        self.m.execute.side_effect=lambda **kw:kw['claim'](self.d,self.d.export_sha256)
        self.assertEqual(self.run_attempt().state,'DISPATCH_DENIED')
        self.store.cancel_ready.assert_called_once()
        self.store.claim.assert_not_called()

    def test_preclaim_cancellation_ack_lost_no_retry(self):
        self.m.execute.side_effect=OSError("transport setup")
        self.store.cancel_ready.side_effect=OSError("commit acknowledgement lost")
        self.assertEqual(self.run_attempt().state,'RECONCILIATION_REQUIRED')
        self.store.cancel_ready.assert_called_once()
        self.store.claim.assert_not_called()

    def test_normal_cancellation_ack_lost_no_retry(self):
        self.m.execute.return_value=Result('DISPATCH_DENIED')
        self.store.cancel_ready.side_effect=OSError("commit acknowledgement lost")
        self.assertEqual(self.run_attempt().state,'RECONCILIATION_REQUIRED')
        self.store.cancel_ready.assert_called_once()
        self.store.claim.assert_not_called()

    def test_preclaim_cancellation_unconfirmed(self):
        self.m.execute.side_effect=OSError("transport setup")
        self.store.cancel_ready.return_value='RECONCILIATION_REQUIRED'
        self.assertEqual(self.run_attempt().state,'RECONCILIATION_REQUIRED')
        self.store.cancel_ready.assert_called_once()
        self.store.claim.assert_not_called()

    def test_lost_claim_ack_not_cancelled_or_retried(self):
        self.store.claim.side_effect=OSError()
        self.m.execute.side_effect=lambda **kw:kw['claim'](self.d,self.d.export_sha256)
        self.assertEqual(self.run_attempt().state,'RECONCILIATION_REQUIRED');self.store.cancel_ready.assert_not_called();self.store.uncertain.assert_called_once();self.m.execute.assert_called_once()
    def test_expiry_during_revalidation_never_reserves(self):
        now = [1000]
        def revalidate(approval):
            now[0] = 1900
            return True
        self.assertEqual(self.run_attempt(clock_ms=lambda:now[0], revalidate=revalidate).state,
                         'EXPORT_NOT_APPROVED')
        self.store.authorize.assert_not_called()
        self.m.execute.assert_not_called()

    def test_gate_closed_during_revalidation_never_reserves(self):
        def revalidate(approval):
            self.env['VETO_OPENROUTER_EXECUTION_ENABLED'] = 'false'
            return True
        self.assertEqual(self.run_attempt(revalidate=revalidate).state, 'EXPORT_NOT_APPROVED')
        self.store.authorize.assert_not_called()

    def test_postclaim_authority_loss_never_starts_provider(self):
        for event in ('cancel', 'expiry', 'gate'):
            with self.subTest(event=event):
                self.setUp()
                now, cancelled = [1000], [False]
                sent = []
                def committed(*args, **kwargs):
                    if event == 'cancel':
                        cancelled[0] = True
                    elif event == 'expiry':
                        now[0] = 1900
                    else:
                        self.env['VETO_OPENROUTER_EXECUTION_ENABLED'] = 'false'
                    return True
                self.store.claim.side_effect = committed
                def transport(**kw):
                    if kw['claim'](self.d,self.d.export_sha256):
                        sent.append(True)
                    return Result('DISPATCH_DENIED')
                self.m.execute.side_effect = transport
                self.assertEqual(self.run_attempt(clock_ms=lambda:now[0],
                    cancelled=lambda:cancelled[0]).state, 'RECONCILIATION_REQUIRED')
                self.assertEqual(sent, [])
                self.store.claim.assert_called_once()
                self.store.uncertain.assert_called_once()
                self.store.cancel_ready.assert_not_called()
                self.m.execute.assert_called_once()

    def test_success_requires_settlement(self):
        def transport(**kw):
            self.assertTrue(kw['claim'](self.d,self.d.export_sha256))
            fields=dict(generation_id='gen-one',model_id=self.d.model_id,provider='Vendor',inference_microusd=1000,allocated_microusd=1000,charged_credits=1)
            self.assertEqual(kw['record'](self.d,Receipt(**fields,sha256=digest(fields))),'settled_new')
            return Result('GENERAL_RESPONSE','hello')
        self.m.execute.side_effect=transport
        self.assertEqual(self.run_attempt().answer,'hello');self.store.record.assert_called_once()
    def test_unsettled_answer_not_delivered(self):
        def transport(**kw):
            kw['claim'](self.d,self.d.export_sha256);return Result('GENERAL_RESPONSE','hello')
        self.m.execute.side_effect=transport
        r=self.run_attempt();self.assertEqual(r.state,'RECONCILIATION_REQUIRED');self.assertIsNone(r.answer)
    def test_approval_binds_provider_and_transport(self):
        self.assertNotEqual(self.a.fingerprint(),self.m.Approval(self.d,'Other',True,False,1900).fingerprint())
        self.assertNotEqual(self.a.fingerprint(),self.m.Approval(self.d,'Vendor',True,True,1900,'vc_pro_monthly_12345678-1234-4123-8123-123456789abc','a'*64).fingerprint())
    def test_invalid_export_no_reservation(self):
        self.assertEqual(self.run_attempt(text='changed').state,'EXPORT_NOT_APPROVED');self.store.authorize.assert_not_called()

    def storage_args(self):
        self.response=Mock();self.response.record.return_value='settled_new'
        self.response.grant.return_value=True;self.response.recover.return_value='hello'
        self.env['VETO_UHI_RESPONSE_STORAGE_ENABLED']='true'
        self.permission=self.m.StoragePermission(self.d.actor,self.d.request_id,UUID(int=3),'ru','a'*64,1800,5000)
        return dict(storage=self.permission,revalidate_storage=Mock(return_value=True))
    def completed(self,**kw):
        self.assertTrue(kw['claim'](self.d,self.d.export_sha256))
        fields=dict(generation_id='gen-one',model_id=self.d.model_id,provider='Vendor',inference_microusd=1000,allocated_microusd=1000,charged_credits=1)
        kw['record_response'](self.d,Receipt(**fields,sha256=digest(fields)),'hello')
        return Result('GENERAL_RESPONSE','hello')
    def test_atomic_response_path(self):
        args=self.storage_args();self.m.execute.side_effect=self.completed
        self.assertEqual(self.run_attempt(**args).answer,'hello')
        self.response.record.assert_called_once();self.store.record.assert_not_called()
        self.assertEqual(self.response.record.call_args.kwargs['conversation'],self.permission.conversation)
    def test_stream_response_path(self):
        args=self.storage_args();self.env['VETO_OPENROUTER_STREAM_ENABLED']='true'
        self.a=self.m.Approval(self.d,'Vendor',True,True,1900,'vc_pro_monthly_12345678-1234-4123-8123-123456789abc','a'*64)
        self.m.execute_stream.side_effect=self.completed
        self.assertEqual(self.run_attempt(**args).answer,'hello');self.response.record.assert_called_once();self.m.execute.assert_not_called()
    def test_storage_revoked_after_claim(self):
        args=self.storage_args();args['revalidate_storage'].side_effect=[True,True,True,True,False]
        self.m.execute.side_effect=self.completed
        r=self.run_attempt(**args);self.assertEqual(r.state,'RESPONSE_STORAGE_UNAVAILABLE');self.assertIsNone(r.answer)
        self.store.record.assert_called_once();self.response.record.assert_not_called()
    def test_storage_wrong_actor(self):
        args=self.storage_args();args['storage']=self.m.StoragePermission(UUID(int=8),self.d.request_id,UUID(int=3),'ru','a'*64,1800,5000)
        self.assertEqual(self.run_attempt(**args).state,'EXPORT_NOT_APPROVED');self.store.authorize.assert_not_called()
    def test_storage_disabled(self):
        args=self.storage_args();del self.env['VETO_UHI_RESPONSE_STORAGE_ENABLED']
        self.assertEqual(self.run_attempt(**args).state,'STORAGE_NOT_APPROVED');self.store.authorize.assert_not_called()
    def test_storage_commit_failure(self):
        args=self.storage_args();self.response.record.side_effect=OSError();self.m.execute.side_effect=self.completed
        r=self.run_attempt(**args);self.assertEqual(r.state,'RECONCILIATION_REQUIRED');self.assertIsNone(r.answer)
        self.store.record.assert_not_called();self.store.uncertain.assert_called_once()

if __name__=='__main__':unittest.main()
