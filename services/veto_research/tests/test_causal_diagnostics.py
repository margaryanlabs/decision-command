import copy
import math
import unittest
from veto_research.causal_diagnostics import review
from veto_research.cross_market import STEP

END = 1800000000000 // STEP * STEP
NOW = END + 1000


def fixture(symbol, key, shift=0, flat=False):
    eid = key*64
    raw = ('c' if key=='a' else 'd')*64
    scope = {'instrument': symbol, 'venue':'binance_us', 'market_type':'spot', 'quote':'USDT', 'timeframe':'1h'}
    closes = {END+i*STEP: 100 if flat else math.exp(4 + .03*math.sin((i-shift)*1.7) + .01*math.cos((i-shift)*.41))
              for i in range(-65,1)}
    row = {'observed_ms':END,'available_ms':END+200,'artifact_id':eid,'evidence_id':eid,'raw_sha256':raw}
    record = {'fresh':True,'artifact_id':eid,'available_ms':END+200,'closes':closes,
              'brief':{'context':scope,'evidence':{'id':eid,'raw_sha256':raw,'observation_time_ms':END,'ingestion_time_ms':END+100}}}
    return row,record


class DiagnosticsTests(unittest.TestCase):
    def setUp(self):
        self.a,x=fixture('BTCUSDT','a');self.b,y=fixture('ETHUSDT','b',shift=1)
        self.records={'a'*64:x,'b'*64:y};self.calls=[]
    def verify(self,row,symbol,cutoff,objects,*,include_closes):
        self.calls.append((symbol,cutoff,include_closes));return self.records[row['artifact_id']]
    def run_case(self,cutoff=NOW,ls='BTCUSDT',rs='ETHUSDT'):
        return review(self.a,self.b,ls,rs,END,cutoff,None,verify=self.verify)
    def test_known_shift(self):
        r=self.run_case();self.assertEqual(r['state'],'DESCRIPTIVE_ASSOCIATION_ONLY')
        for w in r['windows']:
            self.assertEqual([x['right_lag_hours'] for x in w['lags']],[-1,0,1])
            self.assertAlmostEqual(w['lags'][2]['correlation'],1)
            self.assertLess(w['lags'][1]['correlation'],.9)
    def test_matched_window(self):
        for w in self.run_case()['windows']:
            for x in w['lags']:
                self.assertEqual(x['samples'],w['hours']);self.assertEqual(x['left_end_ms'],END-STEP)
                self.assertLessEqual(x['right_end_ms'],END)
                self.assertEqual(x['right_start_ms']-x['left_start_ms'],x['right_lag_hours']*STEP)
    def test_flat_series(self):
        _,self.records['b'*64]=fixture('ETHUSDT','b',flat=True)
        self.assertTrue(all(x['correlation'] is None for w in self.run_case()['windows'] for x in w['lags']))
    def test_missing_close(self):
        self.records['b'*64]['closes'].pop(END-50*STEP)
        self.assertEqual(self.run_case()['state'],'UNAVAILABLE')
    def test_future_close(self):
        self.records['b'*64]['closes'][END+STEP]=100
        self.assertEqual(self.run_case()['state'],'UNAVAILABLE')
    def test_cutoff_and_stale(self):
        for cutoff in (END,END+2*STEP):self.assertEqual(self.run_case(cutoff)['state'],'UNAVAILABLE')
        self.assertEqual(self.calls,[])
    def test_scope_and_duplicate(self):
        self.assertEqual(self.run_case(rs='BTCUSDT')['state'],'UNAVAILABLE')
        self.assertEqual(self.run_case(rs='SOLUSDT')['state'],'UNAVAILABLE')
    def test_receipt_mismatch(self):
        self.records['b'*64]['brief']['evidence']['raw_sha256']='f'*64
        self.assertEqual(self.run_case()['state'],'UNAVAILABLE')
    def test_bad_price(self):
        self.records['b'*64]['closes'][END]=float('nan')
        self.assertEqual(self.run_case()['state'],'UNAVAILABLE')
    def test_no_authority_or_mutation(self):
        before=copy.deepcopy(self.records);r=self.run_case();self.assertEqual(before,self.records)
        self.assertEqual(self.calls,[('BTCUSDT',NOW,True),('ETHUSDT',NOW,True)])
        self.assertEqual(r['verdict'],'NOT_CAUSALLY_IDENTIFIED');self.assertFalse(r['conclusion_allowed']);self.assertFalse(r['grants_execution_authority'])
        self.assertEqual(r['identification_gates']['defensible_counterfactual'],'MISSING')

if __name__=='__main__':unittest.main()
