"""ADV013F: real native planner, synthetic verifier and durable offline admission."""
import json
import sqlite3
import tempfile
import unittest
from contextlib import closing
from dataclasses import replace
from functools import partial
from pathlib import Path
from test_model_gateway import fixture, NOW
from veto_research.model_gateway import plan, ExportApproval
from veto_research.model_admission import OfflineAdmission
from veto_research.model_gateway_validation import bind, canonical, digest, RateCard
from veto_research.model_gateway_integration import OfflineGateway, Limits


class PersistenceTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory(); self.addCleanup(tmp.cleanup)
        self.path = Path(tmp.name)/'ledger.db'; self.key = b'x'*32
        self.ledger = OfflineAdmission(self.path,self.key)
        self.ledger.provision('alice',2000); self.ledger.provision('bob',2000)
        self.row,self.record = fixture(); self.now=NOW
        self.planner=partial(plan,verify=lambda *args:self.record)
        self.gateway=self.new_gateway(self.ledger)

    def new_gateway(self,ledger):
        return OfflineGateway(ledger,resolve_actor=lambda ctx: {'a':'alice','b':'bob'}.get(ctx),
            clock=lambda:self.now,policy=lambda *args:Limits(1000,800,50,RateCard('OPENAI','test',1000000,2000000)),
            planner=self.planner)

    def prepare(self):
        return self.gateway.prepare('a',self.row,'BTCUSDT',None,provider='OPENAI',model_id='test')[0]

    def response(self,binding):
        p,e=json.loads(binding.payload),json.loads(binding.plan)
        return canonical({'request_id':binding.request_id,'payload_hash':e['payload_hash'],
            'provider':'OPENAI','model_id':'test','fact_order':list(p['facts'])})

    def test_restart_and_request_id_only(self):
        b=self.prepare()
        ledger=OfflineAdmission(self.path,self.key)
        gateway=self.new_gateway(ledger)
        out=gateway.complete('a',b.request_id,self.response(b))
        self.assertEqual(out['decision'],'WAIT'); self.assertFalse(out['provider_execution_authorized'])
        self.assertEqual(ledger.remaining('alice'),1000)
        with self.assertRaises(ValueError): gateway.complete('a',b.request_id,self.response(b))

    def test_caller_binding_not_authoritative(self):
        b=self.prepare(); forged=replace(b,payload=b'{}',plan=b'{}')
        self.assertEqual(self.gateway.complete('a',forged,self.response(b))['decision'],'WAIT')

    def test_actor_scope(self):
        b=self.prepare()
        with self.assertRaises(ValueError): self.gateway.complete('b',b.request_id,self.response(b))
        self.assertEqual(self.ledger.remaining('bob'),2000)
        self.gateway.complete('a',b.request_id,self.response(b))

    def test_corrupt_approval(self):
        b=self.prepare()
        with closing(sqlite3.connect(self.path)) as db, db:
            db.execute("UPDATE reservation_bindings SET approval_mac=?",('0'*64,))
        with self.assertRaises(ValueError): self.gateway.complete('a',b.request_id,self.response(b))
        self.assertEqual(self.ledger.remaining('alice'),1000)

    def test_missing_snapshot_fails_closed(self):
        b=self.prepare()
        with closing(sqlite3.connect(self.path)) as db, db: db.execute('DELETE FROM reservation_bindings')
        with self.assertRaises(ValueError): self.gateway.complete('a',b.request_id,self.response(b))
        self.assertEqual(self.ledger.remaining('alice'),1000)

    def test_reserve_expiry_under_lock(self):
        native=self.planner(self.row,'BTCUSDT',NOW,None)
        a=ExportApproval('OPENAI','test',native['native']['payload_hash'],NOW+1000,1000,50)
        planned=self.planner(self.row,'BTCUSDT',NOW,None,provider='OPENAI',model_id='test',approval=a,remaining_microusd=2000)
        b=bind(planned,'a'*32,NOW); approval=self.ledger.sign('alice',b,NOW)
        def expired():
            with closing(sqlite3.connect(self.path,timeout=0)) as db, db:
                with self.assertRaises(sqlite3.OperationalError): db.execute('BEGIN IMMEDIATE')
            return NOW+1000
        with self.assertRaises(ValueError): self.ledger.reserve('alice',b,approval,NOW,clock=expired)
        self.assertEqual(self.ledger.remaining('alice'),2000)
        with closing(sqlite3.connect(self.path)) as db, db:
            self.assertEqual(db.execute('SELECT COUNT(*) FROM reservations').fetchone()[0],0)

    def test_complete_expiry_under_lock(self):
        b=self.prepare(); calls=iter([NOW,NOW,NOW+60000])
        self.gateway.clock=lambda:next(calls)
        with self.assertRaises(ValueError): self.gateway.complete('a',b.request_id,self.response(b))
        with closing(sqlite3.connect(self.path)) as db, db:
            self.assertEqual(db.execute('SELECT state FROM reservations').fetchone()[0],'HELD')
        self.assertEqual(self.ledger.remaining('alice'),1000)

    def test_policy_plan_mismatch(self):
        def wrong(*args,**kwargs):
            r=self.planner(*args,**kwargs)
            if r['state']=='EXTERNAL_PLAN_ONLY':
                r['external_plan']['max_cost_microusd']=999
                r['plan_hash']=digest(r['external_plan'])
            return r
        self.gateway.planner=wrong
        with self.assertRaises(ValueError): self.prepare()
        self.assertEqual(self.ledger.remaining('alice'),2000)


if __name__=='__main__': unittest.main()
