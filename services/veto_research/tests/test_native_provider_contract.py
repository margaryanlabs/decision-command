"""Real native planning path with an injected synthetic evidence verifier."""
import json
import tempfile
import unittest
from functools import partial
from pathlib import Path
from test_model_gateway import fixture, NOW
from veto_research.model_gateway import plan
from veto_research.model_gateway_integration import OfflineGateway, Limits
from veto_research.model_gateway_validation import RateCard, canonical
from veto_research.model_admission import OfflineAdmission
from veto_research.provider_contract import (Capability, FixtureRegistry, PROVIDERS,
    fixture_receipt, reconcile_fixture)


class NativeContractTests(unittest.TestCase):
    def test_native_fixture_roundtrip(self):
        row, record = fixture()
        with tempfile.TemporaryDirectory() as tmp:
            ledger = OfflineAdmission(Path(tmp)/'ledger.db', b'x'*32)
            ledger.provision('researcher', 40000)
            registry = FixtureRegistry(Capability(p,'fixture-'+p.lower(),4096,128) for p in PROVIDERS)
            def policy(actor, provider, model, payload_hash):
                if actor != 'researcher':
                    return None
                registry.select(provider,model,4096,128)
                return Limits(10000,4096,128,RateCard(provider,model,1000000,2000000))
            gateway = OfflineGateway(ledger,resolve_actor=lambda ctx: 'researcher' if ctx=='session' else None,
                                     clock=lambda:NOW,policy=policy,
                                     planner=partial(plan,verify=lambda *args:record))
            for provider in PROVIDERS:
                model = 'fixture-'+provider.lower()
                b, reserved = gateway.prepare('session',row,'BTCUSDT',None,provider=provider,model_id=model)
                e=json.loads(b.plan); p=json.loads(b.payload)
                registry.select(provider,model,len(b.payload),e['max_output_tokens'])
                self.assertFalse(reserved['provider_execution_authorized'])
                self.assertEqual(p['facts']['direction_4h'],'DOWN')
                response={'request_id':b.request_id,'payload_hash':e['payload_hash'],'provider':provider,
                          'model_id':model,'fact_order':list(p['facts'])}
                out=gateway.complete('session',b,canonical(response))
                self.assertEqual(out['contradictions'],['FOUR_HOUR_VS_DAILY'])
                self.assertEqual(out['decision'],'WAIT')
                self.assertFalse(out['provider_execution_authorized'])
                receipt=fixture_receipt(b'y'*32,b.request_id,out['response_hash'],10000,100,50)
                rec=reconcile_fixture(b'y'*32,receipt,request_id=b.request_id,response_hash=out['response_hash'],
                                      cap=10000,max_input_tokens=4096,max_output_tokens=128)
                self.assertEqual(rec['status'],'SYNTHETIC_VERIFIED')
                self.assertEqual(rec['refund_microusd'],0)
            self.assertEqual(ledger.remaining('researcher'),0)


if __name__=='__main__': unittest.main()
