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
        self.m=load(); self.d=Dispatch(); self.a=self.m.Approval(self.d,'Vendor',True,False,1900)
        self.m.Binding.return_value.body=self.d.export_sha256
        self.store=self.m.DispatchStore.return_value
        self.store.authorize.return_value='ready_new';self.store.claim.return_value=True
        self.store.cancel_ready.return_value='cancelled_new';self.store.record.return_value='settled_new'
        self.check=Mock(return_value=True)
        self.env={'VETO_UHI_ORCHESTRATOR_ENABLED':'true','VETO_OPENROUTER_EXECUTION_ENABLED':'true','OPENROUTER_API_KEY':'fixture'}
    def run_attempt(self,**kw):
        args=dict(env=self.env,client=Mock(),connect=Mock(),approval=self.a,text='hello',clock_ms=lambda:1000,
            revalidate=self.check,cancelled=lambda:False,emit=Mock());args.update(kw)
        return self.m.run(**args)
    def test_disabled(self):
        self.assertEqual(self.run_attempt(env={}).state,'DISABLED');self.store.authorize.assert_not_called()
    def test_replay_no_execution(self):
        self.store.authorize.return_value='replay_claimed'
        self.assertEqual(self.run_attempt().state,'DISPATCH_REPLAY_BLOCKED');self.m.execute.assert_not_called()
    def test_revocation_before_claim_releases_ready(self):
        self.check.side_effect=[True,False]
        def transport(**kw):
            self.assertFalse(kw['claim'](self.d,self.d.export_sha256));return Result('DISPATCH_DENIED')
        self.m.execute.side_effect=transport
        self.assertEqual(self.run_attempt().state,'DISPATCH_DENIED');self.store.cancel_ready.assert_called_once();self.store.claim.assert_not_called()
    def test_lost_claim_ack_not_cancelled_or_retried(self):
        self.store.claim.side_effect=OSError()
        self.m.execute.side_effect=lambda **kw:kw['claim'](self.d,self.d.export_sha256)
        self.assertEqual(self.run_attempt().state,'RECONCILIATION_REQUIRED');self.store.cancel_ready.assert_not_called();self.store.uncertain.assert_called_once();self.m.execute.assert_called_once()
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
        self.assertNotEqual(self.a.fingerprint(),self.m.Approval(self.d,'Vendor',True,True,1900).fingerprint())
    def test_invalid_export_no_reservation(self):
        self.assertEqual(self.run_attempt(text='changed').state,'EXPORT_NOT_APPROVED');self.store.authorize.assert_not_called()

if __name__=='__main__':unittest.main()
