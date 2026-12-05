"""Isolated paid lifecycle adapter tests; no real payment, database or inference."""
from dataclasses import dataclass, replace
from datetime import datetime, timezone
import importlib.util
from pathlib import Path
import sys
from types import ModuleType
import unittest
from unittest.mock import Mock, patch
from uuid import UUID

@dataclass(frozen=True)
class PaymentProof:
    actor: UUID
    plan: str
    order_id: str
    starts_ms: int
    ends_ms: int

def load():
    pkg=ModuleType('uhi_paid_fixture');pkg.__path__=[]
    proof=ModuleType(pkg.__name__+'.ai_entitlement_projection');proof.PaymentProof=PaymentProof
    name=pkg.__name__+'.paid_lifecycle'
    spec=importlib.util.spec_from_file_location(name,Path(__file__).resolve().parent.parent/'veto_research'/'paid_lifecycle.py')
    mod=importlib.util.module_from_spec(spec)
    with patch.dict(sys.modules,{pkg.__name__:pkg,proof.__name__:proof,name:mod}):
        spec.loader.exec_module(mod)
    return mod

class PaidLifecycleTests(unittest.TestCase):
    def setUp(self):
        self.m=load()
        self.proof=PaymentProof(UUID(int=1),'PRO','vc_pro_monthly_12345678-1234-4123-8123-123456789abc',1000,2000)
        self.conn=Mock(autocommit=False)
        self.cm=Mock();self.cm.__enter__=Mock(return_value=self.conn);self.cm.__exit__=Mock(return_value=False)
        self.connect=Mock(return_value=self.cm)
        self.adapter=self.m.PaidLifecycle(self.connect)
        self.rev='a'*64
    def value(self,v):
        self.conn.execute.return_value.fetchone.return_value=(v,)
    def test_activation_exact_and_commit(self):
        self.value('activated_new')
        self.assertEqual(self.adapter.activate(self.proof,self.rev),'activated_new')
        self.conn.execute.assert_called_once_with('select uhi_private.activate_paid_term(%s,%s,%s,%s,%s,%s)',
            (self.proof.actor,self.proof.order_id,'PRO',datetime.fromtimestamp(1,timezone.utc),datetime.fromtimestamp(2,timezone.utc),self.rev))
        self.cm.__exit__.assert_called_once_with(None,None,None)
    def test_invalid_proof_never_touches_db(self):
        for p in (replace(self.proof,plan='PLUS'),replace(self.proof,order_id='fake'),
                  replace(self.proof,starts_ms=True),replace(self.proof,ends_ms=10**12),None):
            with self.assertRaises(ValueError):self.adapter.activate(p,self.rev)
        with self.assertRaises(ValueError):self.adapter.activate(self.proof,'bad')
        self.connect.assert_not_called()
    def test_denial_and_replay_are_not_new_grants(self):
        for state in ('disabled','denied','overlap','replay_active'):
            self.value(state);self.assertEqual(self.adapter.activate(self.proof,self.rev),state)
    def test_refund_assertion_and_exact_order(self):
        for flag in (False,1,None,'true'):
            with self.assertRaises(ValueError):self.adapter.revoke(self.proof.actor,self.proof.order_id,verified_refund=flag)
        self.connect.assert_not_called()
        self.value('revoked_new')
        self.assertEqual(self.adapter.revoke(self.proof.actor,self.proof.order_id,verified_refund=True),'revoked_new')
        self.conn.execute.assert_called_once_with('select uhi_private.revoke_paid_term(%s,%s)',(self.proof.actor,self.proof.order_id))
    def test_ambiguous_commit_never_retries(self):
        self.value('activated_new');self.cm.__exit__.side_effect=OSError('lost acknowledgement')
        with self.assertRaises(OSError):self.adapter.activate(self.proof,self.rev)
        self.connect.assert_called_once()
        self.conn.execute.assert_called_once()
    def test_invalid_db_response(self):
        for row in (None,(True,),('unknown',),('activated_new',1)):
            self.conn.execute.return_value.fetchone.return_value=row
            with self.assertRaises(RuntimeError):self.adapter.activate(self.proof,self.rev)
    def test_autocommit_denied(self):
        self.conn.autocommit=True
        with self.assertRaises(RuntimeError):self.adapter.activate(self.proof,self.rev)
        self.conn.execute.assert_not_called()
