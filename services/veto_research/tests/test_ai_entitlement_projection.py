"""Entitlement projection regression tests; no billing or provider calls."""
import importlib.util
from pathlib import Path
import sys
from types import ModuleType
import unittest
from unittest.mock import patch
from uuid import UUID
from dataclasses import dataclass,replace
from enum import Enum

class Mode(Enum):
    PULSE='pulse'
    CORE='core'

@dataclass(frozen=True)
class Entitlement:
    actor: UUID
    plan: str
    source: str
    verified_identity: bool
    active: bool
    valid_until_ms: int
    limited_modes_approved: frozenset
    paid_order_id: str | None = None
    paid_policy_revision: str | None = None

def load():
    pkg=ModuleType('uhi_entitlement_fixture');pkg.__path__=[]
    auth=ModuleType(pkg.__name__+'.trusted_authorization');auth.Entitlement=Entitlement
    policy=ModuleType(pkg.__name__+'.unified_intelligence_policy');policy.Mode=Mode
    name=pkg.__name__+'.ai_entitlement_projection'
    spec=importlib.util.spec_from_file_location(name,Path(__file__).resolve().parent.parent/'veto_research'/'ai_entitlement_projection.py')
    m=importlib.util.module_from_spec(spec)
    with patch.dict(sys.modules,{pkg.__name__:pkg,auth.__name__:auth,policy.__name__:policy,name:m}):
        spec.loader.exec_module(m)
    return m

class EntitlementTests(unittest.TestCase):
    def setUp(self):
        self.m=load();self.actor=UUID(int=1)
        self.a=self.m.Activation(self.actor,'PRO','approved_ai_monthly','vc_pro_monthly_12345678-1234-4123-8123-123456789abc',100,2000,True,frozenset(),'a'*64)
        self.p=self.m.PaymentProof(self.actor,'PRO','vc_pro_monthly_12345678-1234-4123-8123-123456789abc',100,2000)
        self.args=dict(actor=self.actor,verified_identity=True,activation=self.a,payment=self.p,now_ms=1000)
    def project(self,**kw):return self.m.current_entitlement(**dict(self.args,**kw))
    def test_paid_exact(self):
        self.assertEqual(self.project(),Entitlement(self.actor,'PRO','verified_ai_entitlement',True,True,2000,frozenset(),'vc_pro_monthly_12345678-1234-4123-8123-123456789abc','a'*64))
    def test_payment_alone_never_grants(self):
        self.assertIsNone(self.project(activation=None))
    def test_verified_identity_and_owner(self):
        for kw in (dict(verified_identity=False),dict(actor=UUID(int=2)),dict(payment=replace(self.p,actor=UUID(int=2)))):
            self.assertIsNone(self.project(**kw))
    def test_revoke_and_expiry(self):
        for kw in (dict(activation=replace(self.a,active=False)),dict(now_ms=2000),dict(payment=None),dict(payment=replace(self.p,ends_ms=1500))):
            self.assertIsNone(self.project(**kw))
    def test_order_plan_source_mismatch(self):
        for kw in (dict(payment=replace(self.p,order_id='other')),dict(payment=replace(self.p,plan='PLUS')),dict(activation=replace(self.a,source='charts')),dict(activation=replace(self.a,plan='RESEARCH'))):
            self.assertIsNone(self.project(**kw))
    def test_free_requires_separate_approval(self):
        a=replace(self.a,plan='FREE',source='approved_ai_free',source_order=None,policy_revision=None)
        self.assertEqual(self.project(activation=a,payment=None).plan,'FREE')
        self.assertIsNone(self.project(activation=a))
        self.assertIsNone(self.project(activation=replace(a,source='implicit_free'),payment=None))
    def test_future_and_malformed_windows(self):
        for kw in (dict(payment=replace(self.p,starts_ms=1100)),dict(activation=replace(self.a,starts_ms=1100)),dict(payment=replace(self.p,ends_ms=10**12)),dict(now_ms=True),dict(activation=replace(self.a,limited_modes=frozenset({'core'})))):
            self.assertIsNone(self.project(**kw))
    def test_exact_paid_period_and_revision(self):
        for a in (replace(self.a,starts_ms=101),replace(self.a,ends_ms=1999),
                  replace(self.a,policy_revision=None),replace(self.a,policy_revision='bad')):
            self.assertIsNone(self.project(activation=a))
