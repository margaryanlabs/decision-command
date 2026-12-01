import tempfile
import unittest
from pathlib import Path
from veto_research.model_gateway import plan
from veto_research.model_gateway_validation import RateCard, canonical, digest
from veto_research.model_admission import OfflineAdmission
from veto_research.model_gateway_integration import OfflineGateway, Limits

NOW = 1800000000000


def synthetic_planner(row, symbol, cutoff, objects, *, locale='en', provider='NATIVE',
                      model_id=None, approval=None, remaining_microusd=0):
    p = {'schema':'public-financial-explanation-v1','locale':locale,'symbol':symbol,
         'observed_ms':cutoff-1000,'as_of_ms':cutoff,'evidence_id':'f'*64,
         'facts':{'direction_1h':'UP','direction_4h':'DOWN'},'contradictions':['FOUR_HOUR_VS_DAILY'],
         'conclusion':'DIRECTION_CONFLICT','limitations':['VALIDATED_EDGE'],'decision':'WAIT'}
    result = {'state':'NATIVE_READY','native':{'payload':p,'payload_hash':digest(p)},
              'provider_execution_authorized':False,'budget_reserved':False,'llm_calls_attempted':0}
    if provider != 'NATIVE':
        if approval.payload_hash != digest(p) or remaining_microusd < approval.max_cost_microusd:
            return {**result,'state':'NATIVE_ONLY_EXTERNAL_BLOCKED'}
        e = {'provider':provider,'model_id':model_id,'payload_hash':digest(p),'expires_ms':approval.expires_ms,
             'max_cost_microusd':approval.max_cost_microusd,'max_output_tokens':approval.max_output_tokens,
             'max_calls':1,'automatic_fallback':False,'purpose':'EXPLANATION_ONLY'}
        result.update(state='EXTERNAL_PLAN_ONLY',external_plan=e,plan_hash=digest(e))
    return result


class IntegrationTests(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory();self.addCleanup(tmp.cleanup)
        self.ledger=OfflineAdmission(Path(tmp.name)/'ledger.db',b'x'*32)
        self.ledger.provision('alice',2000);self.ledger.provision('bob',2000)
        self.now=NOW;self.limit=Limits(1000,800,50,RateCard('OPENAI','test',1000000,2000000))
        self.gateway=OfflineGateway(self.ledger,resolve_actor=lambda ctx: {'session-a':'alice','session-b':'bob'}.get(ctx),
            clock=lambda:self.now,policy=lambda *args:self.limit,planner=synthetic_planner)
    def prepare(self, ctx='session-a'):
        return self.gateway.prepare(ctx,None,'BTCUSDT',None,provider='OPENAI',model_id='test')
    def response(self,b):
        import json
        e=json.loads(b.plan)
        return {'request_id':b.request_id,'payload_hash':e['payload_hash'],'provider':'OPENAI',
                'model_id':'test','fact_order':['direction_4h','direction_1h']}
    def test_offline_flow(self):
        b,r=self.prepare();self.assertFalse(r['provider_execution_authorized'])
        result=self.gateway.complete('session-a',b,canonical(self.response(b)))
        self.assertEqual(result['decision'],'WAIT');self.assertEqual(result['facts'][0],('direction_4h','DOWN'))
        self.assertFalse(result['provider_execution_authorized']);self.assertEqual(self.ledger.remaining('alice'),1000)
    def test_denied_identity_and_policy(self):
        with self.assertRaises(ValueError): self.prepare('unknown')
        self.limit=None
        with self.assertRaises(ValueError): self.prepare()
        self.assertEqual(self.ledger.remaining('alice'),2000)
    def test_rate_ceiling(self):
        self.limit=Limits(100,800,50,self.limit.rate)
        with self.assertRaises(ValueError): self.prepare()
        self.assertEqual(self.ledger.remaining('alice'),2000)
    def test_rate_mismatch(self):
        self.limit=Limits(1000,800,50,RateCard('GOOGLE','test',1,1))
        with self.assertRaises(ValueError): self.prepare()
    def test_input_size(self):
        self.limit=Limits(1000,10,50,self.limit.rate)
        with self.assertRaises(ValueError): self.prepare()
        self.assertEqual(self.ledger.remaining('alice'),2000)
    def test_response_replay_and_actor(self):
        b,_=self.prepare();raw=canonical(self.response(b))
        with self.assertRaises(ValueError): self.gateway.complete('session-b',b,raw)
        self.gateway.complete('session-a',b,raw)
        with self.assertRaises(ValueError): self.gateway.complete('session-a',b,raw)
        self.assertEqual(self.ledger.remaining('bob'),2000)
    def test_malformed_and_extra(self):
        b,_=self.prepare();r=self.response(b);r['recommendation']='BUY'
        for raw in (canonical(r),b'{"x":1,"x":2}',b' '*16385):
            with self.assertRaises(ValueError): self.gateway.complete('session-a',b,raw)
        self.assertEqual(self.ledger.remaining('alice'),1000)
    def test_expiry(self):
        b,_=self.prepare();self.now+=60000
        with self.assertRaises(ValueError): self.gateway.complete('session-a',b,canonical(self.response(b)))
    def test_duplicate_plan(self):
        self.prepare()
        with self.assertRaises(ValueError): self.prepare()
        self.assertEqual(self.ledger.remaining('alice'),1000)

if __name__=='__main__': unittest.main()
