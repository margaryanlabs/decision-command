import copy
import unittest
from veto_research import hypothesis_book as hb
from veto_research.financial_knowledge_graph import build

END = 1800000000000 // hb.STEP * hb.STEP
NOW = END + 2*hb.STEP + 1000


def fixture(i=0, symbol='BTCUSDT', book=True, conflict=False):
    t=END+i*hb.STEP
    scope={'instrument':symbol,'venue':'binance_us','market_type':'spot','quote':'USDT','timeframe':'1h'}
    raw=hb.digest([symbol,t,'raw']); artifact=hb.digest([symbol,t,'brief'])
    e={**scope,'raw_sha256':raw,'quality':'VALIDATED_CLOSED_CONTIGUOUS','observation_time_ms':t,'ingestion_time_ms':t+100}
    e['id']=hb.digest(e)
    b={'kind':'VETO_MARKET_BRIEF','version':'market-brief-v1','mode':'RULE_BASED','decision':'WAIT','context':scope,
       'evidence':e,'facts':{'close':100,'range_low_24h':90,'range_high_24h':110,'return_1h_pct':1,
                            'last_complete_4h_return_pct':-2 if conflict else 2,'return_24h_pct':3},
       'timeframe_alignment':'CONFLICT' if conflict else 'ALIGNED',
       'hypothesis':{'direction':'UP','status':'UNPROVEN','expires_ms':t+24*hb.STEP,
                     'confirmation':{'metric':'closed_price','operator':'>','threshold':110},
                     'invalidation':{'metric':'closed_price','operator':'<','threshold':90}},
       'market_regime':{'version':'closed-bar-regime-v1','evidence_id':e['id'],'observed_ms':t,
                        'decision':'WAIT','grants_execution_authority':False,'trend':'TREND_UP'}}
    if book:b['hypothesis_book']=hb.build(b)
    row={'symbol':symbol,'observed_ms':t,'available_ms':t+200,'artifact_id':artifact,'evidence_id':e['id'],'raw_sha256':raw}
    return row,{'brief':b,'artifact_id':artifact,'available_ms':t+200}


class GraphTests(unittest.TestCase):
    def setUp(self):
        pairs=[fixture(0),fixture(1,conflict=True),fixture(1,'ETHUSDT',book=False)]
        self.rows=[x[0] for x in pairs];self.records={x[0]['artifact_id']:x[1] for x in pairs};self.calls=[]
    def verify(self,row,symbol,cutoff,objects):
        self.calls.append((symbol,cutoff));return self.records[row['artifact_id']]
    def run_graph(self,rows=None,now=NOW):
        return build(self.rows if rows is None else rows,now,None,verify=self.verify)
    def test_graph_lineage(self):
        r=self.run_graph();self.assertEqual(r['state'],'REPLAY_LINEAGE_ONLY')
        self.assertEqual(sum(n['kind']=='INSTRUMENT' for n in r['nodes']),2)
        self.assertEqual(sum(n['kind']=='OBSERVATION' for n in r['nodes']),3)
        self.assertEqual(sum(n['kind']=='SCENARIO' for n in r['nodes']),6)
        ids={n['id'] for n in r['nodes']};self.assertTrue(all(e['from'] in ids and e['to'] in ids for e in r['edges']))
        self.assertEqual(r['graph_hash'],hb.digest({'nodes':r['nodes'],'edges':r['edges']}))
    def test_legacy_no_backfill(self):
        r=self.run_graph(self.rows[-1:]);self.assertNotIn('HYPOTHESIS_BOOK',[n['kind'] for n in r['nodes']])
    def test_contradiction_not_cause(self):
        r=self.run_graph();e=[e for e in r['edges'] if e['kind']=='RULE_DISAGREEMENT'];self.assertEqual(len(e),1)
        self.assertEqual(e[0]['status'],'DESCRIPTIVE_ONLY');self.assertEqual(r['causal_claim'],'NOT_ESTABLISHED')
    def test_publication_cutoff(self):
        self.assertEqual(self.run_graph(now=END+hb.STEP)['state'],'UNAVAILABLE')
        self.calls=[];self.run_graph();self.assertEqual(self.calls,[(r['symbol'],r['available_ms']) for r in self.rows])
    def test_tampered_book(self):
        self.records[self.rows[0]['artifact_id']]['brief']['hypothesis_book']['low']=1
        self.assertEqual(self.run_graph()['state'],'UNAVAILABLE')
    def test_source_mismatch(self):
        self.records[self.rows[0]['artifact_id']]['brief']['evidence']['raw_sha256']='a'*64
        self.assertEqual(self.run_graph()['state'],'UNAVAILABLE')
    def test_duplicates_and_bounds(self):
        for rows in (self.rows+self.rows,self.rows*17):self.assertEqual(self.run_graph(rows)['state'],'UNAVAILABLE')
        self.assertEqual(self.run_graph([])['state'],'NO_INDEXED_ROWS')
    def test_scope_mismatch(self):
        rows=copy.deepcopy(self.rows);rows[0]['symbol']='SOLUSDT';self.assertEqual(self.run_graph(rows)['state'],'UNAVAILABLE')
    def test_order_invariance_and_no_mutation(self):
        before=copy.deepcopy(self.records);a=self.run_graph();b=self.run_graph(list(reversed(self.rows)))
        self.assertEqual(a,b);self.assertEqual(before,self.records);self.assertFalse(a['grants_execution_authority'])
    def test_missing_or_failed_verifier(self):
        self.records.pop(self.rows[0]['artifact_id']);r=self.run_graph();self.assertEqual(r['state'],'UNAVAILABLE');self.assertEqual(r['nodes'],[])

if __name__=='__main__':unittest.main()
