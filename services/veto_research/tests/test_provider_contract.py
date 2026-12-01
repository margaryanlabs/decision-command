import unittest
from dataclasses import replace
from veto_research.provider_contract import (Capability, FixtureRegistry, PROVIDERS,
    fixture_receipt, reconcile_fixture)


class ContractTests(unittest.TestCase):
    def setUp(self):
        self.registry = FixtureRegistry(Capability(p,'fixture-'+p.lower(),4096,128) for p in PROVIDERS)
        self.secret = b'x'*32
        self.args = dict(request_id='a'*64,response_hash='b'*64,cap=1000,
                         max_input_tokens=500,max_output_tokens=128)
        self.receipt = fixture_receipt(self.secret,'a'*64,'b'*64,1000,200,50)
    def reconcile(self, receipt, **overrides):
        return reconcile_fixture(self.secret,receipt,**{**self.args,**overrides})
    def test_four_fixtures(self):
        for p in PROVIDERS:
            self.assertEqual(self.registry.select(p,'fixture-'+p.lower(),100,100).provider,p)
    def test_unknown_model(self):
        with self.assertRaises(ValueError): self.registry.select('OPENAI','unknown',100,100)
    def test_cross_provider(self):
        with self.assertRaises(ValueError): self.registry.select('OPENAI','fixture-google',100,100)
    def test_bounds(self):
        for size,tokens in ((4097,1),(1,129),(0,1),(1,True)):
            with self.assertRaises(ValueError): self.registry.select('LOCAL','fixture-local',size,tokens)
    def test_duplicate_registry(self):
        c=Capability('LOCAL','fixture-local',100,10)
        with self.assertRaises(ValueError): FixtureRegistry([c,c])
    def test_fixture_only(self):
        with self.assertRaises(ValueError): FixtureRegistry([Capability('OPENAI','real-model',100,10)])
    def test_valid_receipt_no_refund(self):
        r=self.reconcile(self.receipt);self.assertEqual(r['status'],'SYNTHETIC_VERIFIED')
        self.assertEqual(r['retained_microusd'],1000);self.assertEqual(r['refund_microusd'],0)
        self.assertIsNone(r['actual_cost_microusd']);self.assertFalse(r['provider_execution_authorized'])
    def test_tampering(self):
        for r in (None,replace(self.receipt,mac='0'*64),replace(self.receipt,body=b'{}')):
            self.assertEqual(self.reconcile(r)['status'],'INVALID_OR_UNKNOWN')
    def test_binding(self):
        for kwargs in ({'request_id':'c'*64},{'response_hash':'c'*64},{'cap':999}):
            self.assertEqual(self.reconcile(self.receipt,**kwargs)['status'],'INVALID_OR_UNKNOWN')
    def test_usage_bounds(self):
        for kwargs in ({'max_input_tokens':199},{'max_output_tokens':49}):
            self.assertEqual(self.reconcile(self.receipt,**kwargs)['status'],'INVALID_OR_UNKNOWN')
    def test_invalid_issuer(self):
        with self.assertRaises(ValueError): fixture_receipt(b'short','a'*64,'b'*64,1000,1,1)
    def test_repeated_receipt_has_no_effect(self):
        self.assertEqual(self.reconcile(self.receipt),self.reconcile(self.receipt))
        self.assertEqual(self.reconcile(self.receipt)['refund_microusd'],0)


if __name__=='__main__': unittest.main()
