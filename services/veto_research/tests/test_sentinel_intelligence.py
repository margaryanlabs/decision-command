import copy
import sys
import types
import unittest
from unittest.mock import patch
from veto_research.sentinel_intelligence import review_pair
from veto_research.financial_reasoning import STEP

END = 1800000000000 // STEP * STEP
NOW = END + STEP + 1000
SCOPE = {'instrument':'BTCUSDT','venue':'binance_us','market_type':'spot','quote':'USDT','timeframe':'1h'}


def fixture(t, eid, price=100, d4=2, trend='TREND_UP', vol='COMPARABLE'):
    low, high = min(90,price), max(110,price)
    b={'kind':'VETO_MARKET_BRIEF','version':'market-brief-v1','mode':'RULE_BASED','decision':'WAIT','context':SCOPE.copy(),
       'evidence':{**SCOPE,'id':eid,'quality':'VALIDATED_CLOSED_CONTIGUOUS','observation_time_ms':t,'ingestion_time_ms':t+100},
       'facts':{'close':price,'range_low_24h':low,'range_high_24h':high,'return_1h_pct':1,'last_complete_4h_return_pct':d4,'return_24h_pct':3},
       'timeframe_alignment':'ALIGNED' if d4>0 else 'CONFLICT',
       'hypothesis':{'direction':'UP','status':'UNPROVEN','expires_ms':t+24*STEP,'confirmation':{'metric':'closed_price','operator':'>','threshold':high},'invalidation':{'metric':'closed_price','operator':'<','threshold':low}},
       'market_regime':{'version':'closed-bar-regime-v1','evidence_id':eid,'observed_ms':t,'decision':'WAIT','grants_execution_authority':False,'trend':trend,'volatility_state':vol}}
    row={'observed_ms':t,'available_ms':t+200,'artifact_id':eid,'evidence_id':eid}
    return row, {'brief':b,'artifact_id':eid,'available_ms':t+200,'fresh':True}


class SentinelTests(unittest.TestCase):
    def setUp(self):
        self.old,a=fixture(END,'a'*64)
        self.new,b=fixture(END+STEP,'b'*64)
        self.records={self.old['artifact_id']:a,self.new['artifact_id']:b}
        self.calls=[]
        ca=types.ModuleType('veto_research.contextual_agent')
        def verify(row,symbol,cutoff,objects):
            self.calls.append((row['artifact_id'],cutoff))
            return self.records[row['artifact_id']]
        ca.verify_observation=verify
        self.ca=ca
        p=patch.dict(sys.modules,{'veto_research.contextual_agent':ca});p.start();self.addCleanup(p.stop)

    def run_pair(self, at=NOW):
        return review_pair(self.old,self.new,'BTCUSDT',at,object())

    def test_no_change_and_cutoffs(self):
        r=self.run_pair();self.assertEqual(r['state'],'NO_CHECKED_CHANGE');self.assertEqual(r['events'],[])
        self.assertEqual(self.calls,[('a'*64,END+200),('b'*64,NOW)])

    def test_multiple_changes(self):
        _,self.records['b'*64]=fixture(END+STEP,'b'*64,111,-2,'TREND_DOWN','EXPANDING')
        r=self.run_pair();kinds=[e['kind'] for e in r['events']]
        self.assertEqual(kinds.count('CONTRADICTION_OPENED'),2)
        self.assertIn('REGIME_LABEL_CHANGED',kinds);self.assertIn('VOLATILITY_LABEL_CHANGED',kinds)
        self.assertEqual(r['events'][-1]['after'],'CONFIRMED_CONDITION_AT_OBSERVATION')
        self.assertEqual(len({e['event_id'] for e in r['events']}),len(kinds))

    def test_clear_conflict(self):
        _,self.records['a'*64]=fixture(END,'a'*64,d4=-2)
        self.assertEqual(self.run_pair()['events'][0]['kind'],'CONTRADICTION_CLEARED')

    def test_invalidation_and_strict_boundary(self):
        _,self.records['b'*64]=fixture(END+STEP,'b'*64,90)
        self.assertEqual(self.run_pair()['events'],[])
        _,self.records['b'*64]=fixture(END+STEP,'b'*64,89)
        self.assertEqual(self.run_pair()['events'][0]['after'],'INVALIDATED_AT_OBSERVATION')

    def test_gap_late_anchor_and_duplicate(self):
        for prior in ({**self.old,'observed_ms':END-STEP},{**self.old,'available_ms':END+STEP}):
            r=review_pair(prior,self.new,'BTCUSDT',NOW,object())
            self.assertEqual(r['state'],'INCONCLUSIVE_GAP_OR_LATE_ANCHOR');self.assertEqual(r['events'],[])
        self.assertEqual(review_pair(self.new,self.new,'BTCUSDT',NOW,object())['state'],'NO_NEW_OBSERVATION')
        self.assertEqual(self.calls,[])

    def test_missing_stale_future(self):
        self.assertEqual(review_pair(None,self.new,'BTCUSDT',NOW,object())['state'],'MISSING_PAIR')
        self.assertEqual(self.run_pair(END+3*STEP)['state'],'STALE_CURRENT')
        self.assertEqual(self.run_pair(END+STEP)['state'],'UNAVAILABLE');self.assertEqual(self.calls,[])

    def test_replay_failure_and_mismatch(self):
        self.records['b'*64]['available_ms']+=1
        self.assertEqual(self.run_pair()['state'],'UNAVAILABLE')
        def fail(*args): raise ValueError('checksum')
        self.ca.verify_observation=fail
        self.assertEqual(self.run_pair()['state'],'UNAVAILABLE')

    def test_deterministic_events_and_no_authority(self):
        _,self.records['b'*64]=fixture(END+STEP,'b'*64,111)
        before=copy.deepcopy(self.records)
        r=self.run_pair();later=self.run_pair(NOW+100)
        self.assertEqual(r['events'],later['events']);self.assertEqual(before,self.records)
        self.assertEqual(r['decision'],'WAIT');self.assertFalse(r['grants_execution_authority']);self.assertFalse(r['notification_sent'])

    def test_stored_optional_context_not_used(self):
        self.records['b'*64]['brief']['microstructure_context']={'facts':None}
        self.records['b'*64]['brief']['evolution']={'hypothesis_observation':'CONFIRMED_CONDITION_AT_OBSERVATION'}
        self.assertEqual(self.run_pair()['events'],[])

    def test_inconsistent_hypothesis(self):
        self.records['b'*64]['brief']['hypothesis']['confirmation']['threshold']=1000
        self.assertEqual(self.run_pair()['state'],'UNAVAILABLE')


if __name__=='__main__':unittest.main()
