import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from dataclasses import replace
from pathlib import Path
from veto_research.model_admission import OfflineAdmission, strict_json
from veto_research.model_gateway_validation import Binding, canonical, digest

NOW=1800000000000


def fixture(nonce='a'*32, expiry=1000):
    p={'as_of_ms':NOW,'decision':'WAIT'}
    e={'payload_hash':digest(p),'expires_ms':NOW+expiry,'max_cost_microusd':1000}
    return Binding(digest({'plan_hash':digest(e),'nonce':nonce}),canonical(p),canonical(e),nonce)


class AdmissionTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup)
        self.path=Path(self.tmp.name)/'ledger.db';self.secret=b'x'*32
        self.ledger=OfflineAdmission(self.path,self.secret)
        self.ledger.provision('alice',2000);self.ledger.provision('bob',2000)
        self.b=fixture();self.a=self.ledger.sign('alice',self.b,NOW)
    def test_restart(self):
        result=self.ledger.reserve('alice',self.b,self.a,NOW)
        self.assertFalse(result['provider_execution_authorized'])
        self.assertEqual(OfflineAdmission(self.path,self.secret).remaining('alice'),1000)
    def test_actor_binding(self):
        with self.assertRaises(ValueError): self.ledger.reserve('bob',self.b,self.a,NOW)
        self.assertEqual(self.ledger.remaining('bob'),2000)
    def test_signature(self):
        with self.assertRaises(ValueError): self.ledger.reserve('alice',self.b,replace(self.a,mac='0'*64),NOW)
    def test_expiry(self):
        with self.assertRaises(ValueError): self.ledger.reserve('alice',self.b,self.a,NOW+1000)
    def test_replay_rollback(self):
        self.ledger.reserve('alice',self.b,self.a,NOW)
        with self.assertRaises(ValueError): self.ledger.reserve('alice',self.b,self.a,NOW)
        self.assertEqual(self.ledger.remaining('alice'),1000)
    def test_new_nonce_same_plan(self):
        self.ledger.reserve('alice',self.b,self.a,NOW)
        b=fixture('b'*32)
        with self.assertRaises(ValueError): self.ledger.reserve('alice',b,self.ledger.sign('alice',b,NOW),NOW)
        self.assertEqual(self.ledger.remaining('alice'),1000)
    def test_concurrency(self):
        self.ledger.provision('limited',1000)
        def attempt(b):
            l=OfflineAdmission(self.path,self.secret)
            try: l.reserve('limited',b,l.sign('limited',b,NOW),NOW);return True
            except ValueError:return False
        with ThreadPoolExecutor(2) as pool:
            self.assertEqual(sum(pool.map(attempt,[fixture(),fixture('b'*32,1001)])),1)
        self.assertEqual(self.ledger.remaining('limited'),0)
    def test_no_refund(self):
        self.ledger.reserve('alice',self.b,self.a,NOW)
        with self.assertRaises(ValueError): self.ledger.retain_cap('bob',self.b.request_id)
        self.ledger.retain_cap('alice',self.b.request_id)
        with self.assertRaises(ValueError): self.ledger.retain_cap('alice',self.b.request_id)
        self.assertEqual(self.ledger.remaining('alice'),1000)
    def test_strict_parser(self):
        for raw in (b'{"x":1,"x":2}',b'{"x":NaN}',b'{"x":1e999}',b'[]',b' '*16385,b'\xff'):
            with self.assertRaises(ValueError): strict_json(raw)
        self.assertEqual(strict_json(b'{"x":1}'),{'x':1})

if __name__=='__main__': unittest.main()
