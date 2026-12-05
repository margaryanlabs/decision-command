"""Isolated authorization tests with transport and commercial policy seams."""
from dataclasses import dataclass, replace
from enum import Enum
import hashlib
import importlib.util
import json
from pathlib import Path
import sys
from types import ModuleType
import unittest
from unittest.mock import patch
from uuid import UUID

class Mode(Enum):
    PULSE='pulse'; CORE='core'; APEX='apex'; SIGMA='sigma'
class Depth(Enum):
    AUTO='auto'; INSTANT='instant'; MEDIUM='medium'; HIGH='high'; EXTRA_HIGH='extra_high'; MAX='max'
class Coverage(Enum):
    COMPLETE='complete'; GAP='gap'; PARTIAL='partial'; UNAVAILABLE='unavailable'
class DataScope(Enum):
    PUBLIC='public'; PRIVATE='private'; UNKNOWN='unknown'
def digest(v):
    return hashlib.sha256(json.dumps(v,sort_keys=True).encode()).hexdigest()
@dataclass(frozen=True)
class Dispatch:
    actor: UUID=UUID(int=1)
    request_id: UUID=UUID(int=2)
    mode: Mode=Mode.CORE
    model_id: str='vendor/model'
    provider_slug: str='vendor'
    scope: DataScope=DataScope.PUBLIC
    purpose: str='general'
    cap_microusd: int=1000
    output_cap: int=100
    prompt_price_per_million: int=1
    completion_price_per_million: int=2
    expires_ms: int=2000
    export_sha256: str=digest({'text':'hello','stream':False})
@dataclass(frozen=True)
class Approval:
    dispatch: Dispatch
    provider_name: str
    paid: bool
    streaming: bool
    valid_until_ms: int
    paid_order_id: str | None = None
    paid_policy_revision: str | None = None
@dataclass
class Plan:
    modes: tuple
    limited_modes: tuple
    external_budget_microusd: int
@dataclass
class Economy:
    plans: dict

def load():
    pkg=ModuleType('uhi_auth_fixture');pkg.__path__=[]
    mods={pkg.__name__:pkg}
    for name, attrs in {
        'unified_intelligence_policy':dict(Mode=Mode,Depth=Depth,Coverage=Coverage,DataScope=DataScope,DEFAULT_DEPTH={Mode.PULSE:Depth.INSTANT,Mode.CORE:Depth.MEDIUM,Mode.APEX:Depth.HIGH,Mode.SIGMA:Depth.EXTRA_HIGH}),
        'openrouter_execution':dict(Dispatch=Dispatch,digest=digest,body_for=lambda d,t:{'text':t,'stream':False}),
        'openrouter_streaming':dict(stream_body_for=lambda d,t:{'text':t,'stream':True}),
        'execution_orchestrator':dict(Approval=Approval),
        'commercial_economy':dict(Economy=Economy),
    }.items():
        m=ModuleType(pkg.__name__+'.'+name);m.__dict__.update(attrs);mods[m.__name__]=m
    name=pkg.__name__+'.trusted_authorization'
    spec=importlib.util.spec_from_file_location(name,Path(__file__).resolve().parent.parent/'veto_research'/'trusted_authorization.py')
    m=importlib.util.module_from_spec(spec);mods[name]=m
    with patch.dict(sys.modules,mods):spec.loader.exec_module(m)
    return m

class AuthorizationTests(unittest.TestCase):
    def setUp(self):
        self.m=load();d=Dispatch();self.d=d
        self.e=self.m.Entitlement(d.actor,'PRO','verified_ai_entitlement',True,True,1800,frozenset(),'vc_pro_monthly_12345678-1234-4123-8123-123456789abc','a'*64)
        self.c=self.m.Consent(d.actor,d.request_id,d.export_sha256,DataScope.PUBLIC,True,1900)
        self.p=self.m.Endpoint(d.model_id,d.provider_slug,'Vendor',d.mode,True,True,True,1,2,100,1000,1700)
        self.args=dict(economy=Economy({'PRO':Plan(tuple(Mode),(Mode.SIGMA,),9000000),'FREE':Plan((Mode.PULSE,Mode.CORE),(Mode.CORE,),50000)}),dispatch=d,text='hello',depth=Depth.AUTO,coverage=Coverage.GAP,entitlement=self.e,consent=self.c,endpoint=self.p,streaming=False,now_ms=1000,enabled=True)
    def issue(self,**kw):return self.m.issue(**dict(self.args,**kw))
    def test_approved_expiry_and_paid(self):
        a=self.issue();self.assertEqual(a,Approval(self.d,'Vendor',True,False,1700,'vc_pro_monthly_12345678-1234-4123-8123-123456789abc','a'*64))
    def test_charts_and_operator_not_ai_entitlement(self):
        for source in ('charts','operator','legacy'):
            self.assertIsNone(self.issue(entitlement=replace(self.e,source=source)))
    def test_identity_and_revocation(self):
        for e in (replace(self.e,actor=UUID(int=3)),replace(self.e,active=False),replace(self.e,verified_identity=False)):
            self.assertIsNone(self.issue(entitlement=e))
    def test_consent_exact_and_fresh(self):
        for c in (replace(self.c,explicit=False),replace(self.c,request_id=UUID(int=4)),replace(self.c,body_sha256='a'*64),replace(self.c,valid_until_ms=1000),replace(self.c,scope=DataScope.PRIVATE)):
            self.assertIsNone(self.issue(consent=c))
        self.assertIsNone(self.issue(text='changed'))
    def test_native_and_nondefault_depth_not_exported(self):
        for coverage in (Coverage.COMPLETE,Coverage.PARTIAL,Coverage.UNAVAILABLE):self.assertIsNone(self.issue(coverage=coverage))
        self.assertIsNone(self.issue(depth=Depth.MAX))
    def test_limited_mode_requires_separate_approval(self):
        e=replace(self.e,plan='FREE',paid_order_id=None,paid_policy_revision=None);self.assertIsNone(self.issue(entitlement=e))
        a=self.issue(entitlement=replace(e,limited_modes_approved=frozenset((Mode.CORE,))))
        self.assertFalse(a.paid)
    def test_endpoint_exact_attestation(self):
        for p in (replace(self.p,provider_slug='other'),replace(self.p,quality_passed=False),replace(self.p,privacy_passed=False),replace(self.p,quoted_cap_microusd=2000),replace(self.p,prompt_price_per_million=3),replace(self.p,valid_until_ms=1000)):
            self.assertIsNone(self.issue(endpoint=p))
    def test_revalidation_changed_provider_or_expiry(self):
        a=self.issue();self.assertTrue(self.m.still_valid(a,**self.args))
        self.assertFalse(self.m.still_valid(a,**dict(self.args,endpoint=replace(self.p,provider_name='Other'))))
        self.assertFalse(self.m.still_valid(a,**dict(self.args,now_ms=1700)))
    def test_stream_body_needs_distinct_consent(self):
        self.assertIsNone(self.issue(streaming=True))
        d=replace(self.d,export_sha256=digest({'text':'hello','stream':True}));c=replace(self.c,body_sha256=d.export_sha256)
        self.assertTrue(self.issue(dispatch=d,consent=c,streaming=True).streaming)
        self.assertIsNone(self.issue(dispatch=d,consent=c,streaming=True,endpoint=replace(self.p,streaming=False)))
    def test_exact_term_and_revision_revalidation(self):
        a=self.issue()
        for e in (replace(self.e,paid_order_id=None),replace(self.e,paid_policy_revision='bad'),
                  replace(self.e,paid_order_id='vc_plus_monthly_12345678-1234-4123-8123-123456789abc')):
            self.assertIsNone(self.issue(entitlement=e))
        for e in (replace(self.e,paid_order_id='vc_pro_monthly_12345678-1234-4123-8123-123456789abd'),
                  replace(self.e,paid_policy_revision='b'*64)):
            self.assertIsNotNone(self.issue(entitlement=e))
            self.assertFalse(self.m.still_valid(a,**dict(self.args,entitlement=e)))
    def test_disabled(self):self.assertIsNone(self.issue(enabled=False))

if __name__=='__main__':unittest.main()
