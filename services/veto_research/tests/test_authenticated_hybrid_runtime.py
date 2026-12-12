"""Isolated composition contract tests; no real session, DB or provider."""
import importlib.util
from pathlib import Path
import sys
from types import ModuleType
import unittest
from unittest.mock import Mock, patch
from uuid import UUID
from dataclasses import dataclass

@dataclass(frozen=True)
class Dispatch:
    actor: UUID=UUID(int=1)
    request_id: UUID=UUID(int=2)

@dataclass(frozen=True)
class StoragePermission:
    actor: UUID
    request: UUID

@dataclass(frozen=True)
class Result:
    state: str

def load():
    pkg=ModuleType('uhi_runtime_fixture');pkg.__path__=[]
    mods={pkg.__name__:pkg}
    for name, attrs in {
        'trusted_authorization':dict(issue=Mock(return_value='approval'),still_valid=Mock(return_value=True)),
        'execution_orchestrator':dict(run=Mock(return_value=Result('GENERAL_RESPONSE')),StoragePermission=StoragePermission),
        'openrouter_execution':dict(Dispatch=Dispatch,Result=Result),
    }.items():
        m=ModuleType(pkg.__name__+'.'+name);m.__dict__.update(attrs);mods[m.__name__]=m
    name=pkg.__name__+'.authenticated_hybrid_runtime'
    spec=importlib.util.spec_from_file_location(name,Path(__file__).resolve().parent.parent/'veto_research'/'authenticated_hybrid_runtime.py')
    m=importlib.util.module_from_spec(spec);mods[name]=m
    with patch.dict(sys.modules,mods):spec.loader.exec_module(m)
    return m

class RuntimeTests(unittest.TestCase):
    def setUp(self):
        self.m=load();self.d=Dispatch()
        self.owner=Mock(return_value=self.d.actor)
        self.proj=Mock(return_value=dict(economy=object(),entitlement=object(),consent=object(),endpoint=object()))
        self.args=dict(env={'VETO_UHI_AUTHENTICATED_RUNTIME_ENABLED':'true'},client=Mock(),connect=Mock(),
            dispatch=self.d,text='hello',depth='auto',coverage='gap',streaming=False,clock_ms=lambda:1000,
            verify_actor=self.owner,load_projections=self.proj,cancelled=lambda:False,emit=Mock())
    def invoke(self,**kw):return self.m.authenticated_run(**dict(self.args,**kw))
    def test_disabled(self):
        self.assertEqual(self.invoke(env={}).state,'DISABLED');self.owner.assert_not_called()
    def test_wrong_owner(self):
        self.owner.return_value=UUID(int=8)
        self.assertEqual(self.invoke().state,'EXPORT_NOT_APPROVED')
        self.proj.assert_not_called();self.m.run.assert_not_called()
    def test_projection_extra_fields_denied(self):
        self.proj.return_value['actor']='browser'
        self.assertEqual(self.invoke().state,'EXPORT_NOT_APPROVED');self.m.issue.assert_not_called()
    def test_revoked_session_rechecked(self):
        self.assertEqual(self.invoke().state,'GENERAL_RESPONSE')
        revalidate=self.m.run.call_args.kwargs['revalidate']
        self.assertTrue(revalidate('approval'))
        self.proj.assert_called_with(self.d.actor,self.d.request_id)
        self.owner.return_value=None
        self.assertFalse(revalidate('approval'))
        self.assertEqual(self.proj.call_count,2)
    def test_projection_failure_denies(self):
        self.invoke();revalidate=self.m.run.call_args.kwargs['revalidate']
        self.proj.side_effect=OSError()
        self.assertFalse(revalidate('approval'))
    def test_storage_separate_owner_and_consent(self):
        p=StoragePermission(self.d.actor,self.d.request_id)
        verify=Mock(return_value=False)
        self.assertEqual(self.invoke(storage=p,verify_storage=verify).state,'STORAGE_NOT_APPROVED')
        self.m.run.assert_not_called()
        verify.return_value=True
        self.assertEqual(self.invoke(storage=p,verify_storage=verify).state,'GENERAL_RESPONSE')
        self.assertFalse(self.m.run.call_args.kwargs['revalidate_storage'](StoragePermission(UUID(int=3),self.d.request_id)))
    def test_initial_policy_denial(self):
        self.m.issue.return_value=None
        self.assertEqual(self.invoke().state,'EXPORT_NOT_APPROVED');self.m.run.assert_not_called()

    def test_runtime_disable_latches_for_inflight_request(self):
        flag='VETO_UHI_AUTHENTICATED_RUNTIME_ENABLED'
        def run(**kw):
            kw['emit']('first')
            self.args['env'][flag]='false'
            self.assertTrue(kw['cancelled']())
            self.assertFalse(kw['revalidate']('approval'))
            kw['emit']('second')
            self.args['env'][flag]='true'
            self.assertTrue(kw['cancelled']())
            kw['emit']('third')
            return Result('GENERAL_RESPONSE')
        self.m.run.side_effect=run
        self.assertEqual(self.invoke().state,'RECONCILIATION_REQUIRED')
        self.args['emit'].assert_called_once_with('first')
    def test_runtime_disabled_during_projection(self):
        def loader(*args):
            self.args['env']['VETO_UHI_AUTHENTICATED_RUNTIME_ENABLED']='false'
            return self.proj.return_value
        self.assertEqual(self.invoke(load_projections=loader).state,'EXPORT_NOT_APPROVED')
        self.m.run.assert_not_called()
    def test_invalid_delivery_callbacks(self):
        for field in ('cancelled','emit'):
            self.assertEqual(self.invoke(**{field:None}).state,'EXPORT_NOT_APPROVED')
        self.m.run.assert_not_called()
