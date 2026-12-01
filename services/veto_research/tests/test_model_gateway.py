import copy
import unittest
from dataclasses import replace
from veto_research import hypothesis_book as hb
from veto_research.model_gateway import plan, ExportApproval

END=1800000000000//hb.STEP*hb.STEP
NOW=END+1000


def fixture():
    scope={'instrument':'BTCUSDT','venue':'binance_us','market_type':'spot','quote':'USDT','timeframe':'1h'}
    e={**scope,'raw_sha256':'a'*64,'quality':'VALIDATED_CLOSED_CONTIGUOUS','observation_time_ms':END,'ingestion_time_ms':END+100}
    e['id']=hb.digest(e)
    b={'version':'market-brief-v1','mode':'RULE_BASED','decision':'WAIT','context':scope,'evidence':e,
       'facts':{'close':100,'range_low_24h':90,'range_high_24h':110,'return_1h_pct':1,'last_complete_4h_return_pct':-2,'return_24h_pct':3},
       'timeframe_alignment':'CONFLICT','hypothesis':{'direction':'UP','status':'UNPROVEN',
       'confirmation':{'metric':'closed_price','operator':'>','threshold':110},'invalidation':{'metric':'closed_price','operator':'<','threshold':90}}}
    row={'observed_ms':END,'available_ms':END+200,'artifact_id':'b'*64,'evidence_id':e['id'],'raw_sha256':'a'*64}
    return row,{'brief':b,'artifact_id':'b'*64,'available_ms':END+200,'fresh':True}


class GatewayTests(unittest.TestCase):
    def setUp(self):
        self.row,self.record=fixture();self.calls=[]
        self.sha=self.run_case()['native']['payload_hash'];self.calls=[]
        self.approval=ExportApproval('OPENAI','test-model',self.sha,NOW+60000,1000,256)
    def verify(self,row,symbol,cutoff,objects):
        self.calls.append((symbol,cutoff));return self.record
    def run_case(self,**kwargs):
        return plan(self.row,'BTCUSDT',kwargs.pop('cutoff',NOW),None,verify=self.verify,**kwargs)
    def external(self,**kwargs):
        args=dict(provider='OPENAI',model_id='test-model',approval=self.approval,remaining_microusd=1000);args.update(kwargs)
        return self.run_case(**args)
    def test_native_default(self):
        r=self.run_case();self.assertEqual(r['state'],'NATIVE_READY');self.assertEqual(r['native']['payload']['contradictions'],['FOUR_HOUR_VS_DAILY'])
        self.assertEqual(self.calls,[('BTCUSDT',NOW)]);self.assertIsNone(r['external_plan'])
    def test_external_plan_only(self):
        r=self.external();self.assertEqual(r['state'],'EXTERNAL_PLAN_ONLY');self.assertEqual(r['external_plan']['max_calls'],1)
        self.assertFalse(r['provider_execution_authorized']);self.assertFalse(r['budget_reserved']);self.assertEqual(r['llm_calls_attempted'],0)
    def test_default_deny(self):
        for a in (None,replace(self.approval,provider='GOOGLE'),replace(self.approval,model_id='different')):
            self.assertEqual(self.external(approval=a)['state'],'NATIVE_ONLY_EXTERNAL_BLOCKED')
    def test_payload_and_locale_binding(self):
        self.assertEqual(self.external(locale='ru')['state'],'NATIVE_ONLY_EXTERNAL_BLOCKED')
        self.assertEqual(self.external(approval=replace(self.approval,payload_hash='f'*64))['state'],'NATIVE_ONLY_EXTERNAL_BLOCKED')
    def test_budget(self):
        for n in (0,999,True,-1): self.assertEqual(self.external(remaining_microusd=n)['state'],'NATIVE_ONLY_EXTERNAL_BLOCKED')
        self.assertEqual(self.external(approval=replace(self.approval,max_cost_microusd=0))['state'],'NATIVE_ONLY_EXTERNAL_BLOCKED')
    def test_expiry_and_token_bounds(self):
        for a in (replace(self.approval,expires_ms=NOW),replace(self.approval,expires_ms=NOW+300001),replace(self.approval,max_output_tokens=513)):
            self.assertEqual(self.external(approval=a)['state'],'NATIVE_ONLY_EXTERNAL_BLOCKED')
    def test_stale_future_no_read(self):
        for t in (END,END+2*hb.STEP):self.assertEqual(self.run_case(cutoff=t)['state'],'UNAVAILABLE')
        self.assertEqual(self.calls,[])
    def test_mismatch(self):
        self.record['brief']['evidence']['raw_sha256']='f'*64;self.assertEqual(self.run_case()['state'],'UNAVAILABLE')
    def test_projection_ignores_private_context(self):
        self.record['brief']['microstructure_context']={'private':'SECRET'};self.record['brief']['question']='PRIVATE QUESTION'
        r=self.external();self.assertEqual(r['state'],'EXTERNAL_PLAN_ONLY');self.assertNotIn('SECRET',str(r));self.assertNotIn('PRIVATE QUESTION',str(r))
    def test_unsupported_provider_and_model(self):
        self.assertEqual(self.run_case(provider='OTHER')['state'],'UNAVAILABLE')
        self.assertEqual(self.external(model_id='https://bad?secret=yes')['state'],'NATIVE_ONLY_EXTERNAL_BLOCKED')
    def test_deterministic_no_mutation(self):
        before=copy.deepcopy((self.row,self.record));self.assertEqual(self.external(),self.external());self.assertEqual(before,(self.row,self.record))
        self.assertFalse(self.external()['grants_execution_authority'])

if __name__=='__main__':unittest.main()
