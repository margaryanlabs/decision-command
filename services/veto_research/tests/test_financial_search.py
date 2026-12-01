from dataclasses import replace
import copy
from contextlib import contextmanager
import unittest
from unittest.mock import patch
import sys
import types
from veto_research.financial_search import SearchQuery, search, configured
from veto_research.financial_reasoning import STEP

END=1800000000000//STEP*STEP
SCOPE={'instrument':'BTCUSDT','venue':'binance_us','market_type':'spot','quote':'USDT','timeframe':'1h'}


def fixture(i, conflict=False):
    t=END+i*STEP; eid=f'{i+1:064x}'; raw='f'*64
    row={'observed_ms':t,'available_ms':t+200,'artifact_id':eid,'evidence_id':eid,'raw_sha256':raw}
    b={'kind':'VETO_MARKET_BRIEF','version':'market-brief-v1','mode':'RULE_BASED','decision':'WAIT','context':SCOPE.copy(),
       'evidence':{**SCOPE,'id':eid,'raw_sha256':raw,'quality':'VALIDATED_CLOSED_CONTIGUOUS','observation_time_ms':t,'ingestion_time_ms':t+100},
       'facts':{'close':100,'range_low_24h':90,'range_high_24h':110,'return_1h_pct':1,'last_complete_4h_return_pct':-2 if conflict else 2,'return_24h_pct':3},
       'timeframe_alignment':'CONFLICT' if conflict else 'ALIGNED',
       'hypothesis':{'direction':'UP','status':'UNPROVEN','confirmation':{'metric':'closed_price','operator':'>','threshold':110},'invalidation':{'metric':'closed_price','operator':'<','threshold':90}},
       'market_regime':{'version':'closed-bar-regime-v1','evidence_id':eid,'observed_ms':t,'decision':'WAIT','grants_execution_authority':False,'trend':'TREND_UP','volatility_state':'EXPANDING' if conflict else 'COMPARABLE'}}
    return row,{'brief':b,'artifact_id':eid,'available_ms':t+200}


class SearchTests(unittest.TestCase):
    def setUp(self):
        a,b,c=[fixture(i,i==1) for i in range(3)]
        self.rows=[x[0] for x in (a,b,c)];self.records={x[0]['artifact_id']:x[1] for x in (a,b,c)}
        self.q=SearchQuery('BTCUSDT',END,END+2*STEP+1000);self.calls=[]
    def verify(self,row,symbol,cutoff,objects):
        self.calls.append((row['evidence_id'],cutoff));return self.records[row['artifact_id']]
    def run_query(self,q=None,rows=None):
        return search(self.q if q is None else q,self.rows if rows is None else rows,object(),verify=self.verify)
    def test_bilingual_controlled_terms(self):
        a=self.run_query(replace(self.q,text='contradiction expanding'));b=self.run_query(replace(self.q,text='противоречие расширение'))
        self.assertEqual(a,b);self.assertEqual(a['matching_count'],1);self.assertEqual(a['hits'][0]['observed_ms'],END+STEP)
    def test_exact_filters(self):
        r=self.run_query(replace(self.q,direction='UP',regime='TREND_UP',contradiction='FOUR_HOUR_VS_DAILY'))
        self.assertEqual(r['matching_count'],1);self.assertEqual(r['hits'][0]['hypothesis_status'],'UNPROVEN')
    def test_recency_limit_and_order(self):
        q=replace(self.q,limit=2);r=self.run_query(q)
        self.assertEqual(r,self.run_query(q,list(reversed(self.rows))));self.assertEqual(r['matching_count'],3);self.assertTrue(r['truncated'])
        self.assertEqual([h['observed_ms'] for h in r['hits']],[END+2*STEP,END+STEP])
    def test_publication_cutoff_and_historical_clock(self):
        self.run_query();self.assertEqual(self.calls,[(r['evidence_id'],r['available_ms']) for r in self.rows])
        r=self.run_query(replace(self.q,as_of_ms=END+STEP),self.rows[:2]);self.assertEqual(r['state'],'UNAVAILABLE')
    def test_invalid_queries(self):
        for q in (replace(self.q,text='risk budget'),replace(self.q,text='!!!'),replace(self.q,limit=True),replace(self.q,start_ms=END-8*24*STEP)):
            with self.assertRaises(ValueError):self.run_query(q)
        self.assertEqual(self.calls,[])
    def test_no_results_not_global_claim(self):
        r=self.run_query(replace(self.q,direction='DOWN'));self.assertEqual(r['state'],'NO_MATCHES_IN_SUPPLIED_ROWS');self.assertFalse(r['corpus_completeness_verified_here'])
    def test_duplicate_and_overflow(self):
        self.assertEqual(self.run_query(rows=self.rows+[self.rows[0]])['state'],'UNAVAILABLE')
        self.assertEqual(self.run_query(rows=self.rows*100)['state'],'UNAVAILABLE')
    def test_wrong_source_rejected(self):
        self.records[self.rows[1]['artifact_id']]['brief']['evidence']['raw_sha256']='e'*64
        r=self.run_query();self.assertEqual(r['state'],'UNAVAILABLE');self.assertEqual(r['hits'],[])
    def test_no_mutation_authority_or_optional_context(self):
        self.records[self.rows[0]['artifact_id']]['brief']['microstructure_context']={'facts':None}
        before=copy.deepcopy(self.records);r=self.run_query();self.assertEqual(before,self.records);self.assertFalse(r['grants_execution_authority']);self.assertFalse(r['neural_retrieval'])
    def test_disabled_no_reads(self):
        def deny(*a):raise AssertionError('no read')
        with patch.dict('os.environ',{'VETO_CONTINUOUS_MARKET_ENABLED':'false'}):
            self.assertEqual(configured(self.q,deny,'actor',store_factory=deny)['state'],'NOT_CONFIGURED')
    def test_configured_bounded_query(self):
        seen=[];rows=self.rows
        class Conn:
            def execute(self,sql,args):seen.append((sql,args));return self
            def fetchall(self):return list(reversed(rows))
        @contextmanager
        def session(actor):
            self.assertEqual(actor,'actor');yield Conn()
        module=types.ModuleType('veto_research.contextual_agent');module.verify_observation=self.verify
        with patch.dict(sys.modules,{'veto_research.contextual_agent':module}),patch.dict('os.environ',{'VETO_CONTINUOUS_MARKET_ENABLED':'true','VETO_MARKET_BRIEF_SOURCE_APPROVED':'true'}):
            r=configured(self.q,session,'actor',store_factory=object)
        self.assertEqual(r['matching_count'],3);self.assertEqual(seen[0][1],('BTCUSDT',END,self.q.as_of_ms,self.q.as_of_ms,201))

if __name__=='__main__':unittest.main()
