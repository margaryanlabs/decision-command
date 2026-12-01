import unittest
from concurrent.futures import ThreadPoolExecutor
from veto_research.model_gateway_validation import bind, digest, validate_response, ReferenceLedger, RateCard

NOW=1800000000000

def fixture(nonce='a'*32):
    p={'schema':'public-financial-explanation-v1','locale':'en','symbol':'BTCUSDT','observed_ms':NOW-1000,
       'as_of_ms':NOW,'evidence_id':'f'*64,'facts':{'direction_1h':'UP','direction_4h':'DOWN'},
       'contradictions':['FOUR_HOUR_VS_DAILY'],'conclusion':'DIRECTION_CONFLICT','limitations':['VALIDATED_EDGE'],'decision':'WAIT'}
    e={'provider':'OPENAI','model_id':'test','payload_hash':digest(p),'expires_ms':NOW+1000,
       'max_cost_microusd':1000,'max_output_tokens':100,'max_calls':1,'automatic_fallback':False,'purpose':'EXPLANATION_ONLY'}
    g={'state':'EXTERNAL_PLAN_ONLY','provider_execution_authorized':False,'budget_reserved':False,'llm_calls_attempted':0,
       'native':{'payload':p,'payload_hash':digest(p)},'external_plan':e,'plan_hash':digest(e)}
    b=bind(g,nonce,NOW)
    r={'request_id':b.request_id,'payload_hash':digest(p),'provider':'OPENAI','model_id':'test','fact_order':list(p['facts'])}
    return g,b,r

class ValidationTests(unittest.TestCase):
    def setUp(self):
        self.g,self.b,self.r=fixture()
        self.rate=RateCard('OPENAI','test',1000000,2000000)
    def test_native_truth(self):
        self.r['fact_order'].reverse()
        out=validate_response(self.b,self.r,NOW)
        self.assertEqual(out['facts'][0],('direction_4h','DOWN'));self.assertFalse(out['grants_execution_authority'])
        self.assertEqual(out['decision'],'WAIT')
    def test_mutation(self):
        self.g['native']['payload']['facts']['direction_4h']='UP'
        with self.assertRaises(ValueError): bind(self.g,'a'*32,NOW)
        self.assertEqual(validate_response(self.b,self.r,NOW)['facts'][1][1],'DOWN')
    def test_extra_claim(self):
        self.r['recommendation']='BUY'
        with self.assertRaises(ValueError): validate_response(self.b,self.r,NOW)
    def test_wrong_binding(self):
        for k in ('request_id','payload_hash','provider','model_id'):
            with self.assertRaises(ValueError): validate_response(self.b,{**self.r,k:'wrong'},NOW)
    def test_expired(self):
        with self.assertRaises(ValueError): validate_response(self.b,self.r,NOW+1000)
    def test_missing_duplicate_unknown(self):
        for order in ([],['direction_1h']*2,['direction_1h','invented']):
            with self.assertRaises(ValueError): validate_response(self.b,{**self.r,'fact_order':order},NOW)
    def test_settlement(self):
        ledger=ReferenceLedger(1000);self.assertEqual(ledger.reserve(self.b,NOW,self.rate,100),1000)
        self.assertEqual(ledger.available,0);self.assertEqual(ledger.settle(self.b.request_id,30,20)['charged_microusd'],70)
        self.assertEqual(ledger.available,930)
        with self.assertRaises(ValueError): ledger.settle(self.b.request_id,0,0)
    def test_unknown(self):
        ledger=ReferenceLedger(1000);ledger.reserve(self.b,NOW,self.rate,100)
        self.assertEqual(ledger.settle(self.b.request_id,101,0)['charged_microusd'],1000);self.assertEqual(ledger.available,0)
    def test_cost_ceiling(self):
        ledger=ReferenceLedger(1000)
        with self.assertRaises(ValueError): ledger.reserve(self.b,NOW,self.rate,1000)
        self.assertEqual(ledger.available,1000)
    def test_concurrent_budget(self):
        ledger=ReferenceLedger(1000)
        def attempt(b):
            try: ledger.reserve(b,NOW,self.rate,100);return True
            except ValueError:return False
        g,_,_=fixture('b'*32);g['external_plan']['model_id']='test'
        g['external_plan']['expires_ms']+=1;g['plan_hash']=digest(g['external_plan'])
        other=bind(g,'b'*32,NOW)
        with ThreadPoolExecutor(2) as pool: results=list(pool.map(attempt,[self.b,other]))
        self.assertEqual(sum(results),1);self.assertEqual(ledger.available,0)
    def test_same_plan_new_nonce(self):
        ledger=ReferenceLedger(3000);ledger.reserve(self.b,NOW,self.rate,100)
        with self.assertRaises(ValueError): ledger.reserve(fixture('b'*32)[1],NOW,self.rate,100)
    def test_replay(self):
        ledger=ReferenceLedger(3000);ledger.reserve(self.b,NOW,self.rate,100);ledger.settle(self.b.request_id,0,0)
        with self.assertRaises(ValueError): ledger.reserve(self.b,NOW,self.rate,100)

if __name__=='__main__': unittest.main()
