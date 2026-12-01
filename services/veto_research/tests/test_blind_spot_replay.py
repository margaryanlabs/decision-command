import copy
import sys
import types
import unittest
from unittest.mock import patch
from test_blind_spot import brief, regime, funding, NOW, END
from veto_research.blind_spot_replay import review_indexed


def observation():
    b = brief()
    regime(b)
    return {'brief': b, 'fresh': True, 'artifact_id': 'f'*64, 'available_ms': END+200}


def context(complete=True):
    b = brief()
    funding(b)
    c = b['microstructure_context']
    c['as_of_ms'] = NOW
    depth = {'scope': {'instrument':'BTCUSDT','venue':'binance_us','market':'spot','quote':'USDT'},
             'source':'depth','decision':'WAIT','grants_execution_authority':False,
             'evidence_id':'d'*64,'captured_ms':NOW-1,'valid_until_ms':NOW+1}
    rows = []
    for side in ('BUY','SELL'):
        for target in (100,1000,10000):
            rows.append({'side':side,'target_quote_usdt':target,'observed_quote_usdt':str(target if complete else target//2),
                         'complete':complete,'average_price':'101' if complete else None,
                         'mid_deviation_bps':'10' if complete else None})
    depth['liquidity'] = {'version':'liquidity-walk-v1','scope':depth['scope'].copy(),
                         'evidence_id':'d'*64,'rows':rows,'snapshot_only':True,'fees_included':False,
                         'grants_execution_authority':False,'used_for_hypothesis':False,'decision':'WAIT'}
    c['facts']['depth'] = depth
    return c


class ReplayTests(unittest.TestCase):
    def setUp(self):
        self.ca = types.ModuleType('veto_research.contextual_agent')
        self.mc = types.ModuleType('veto_research.microstructure_context')
        self.obs = observation()
        self.ctx = context()
        self.ca.verify_observation = lambda *a: self.obs
        self.mc.configured = lambda *a, **kw: self.ctx
        self.p = patch.dict(sys.modules, {self.ca.__name__:self.ca,self.mc.__name__:self.mc})
        self.p.start();self.addCleanup(self.p.stop)

    def run_review(self, **kw):
        return review_indexed({'index':1},'BTCUSDT',NOW,object(),**kw)

    def test_existing_replay_and_no_authority(self):
        r=self.run_review()
        self.assertEqual(r['state'],'REPLAY_REVIEWED')
        self.assertEqual(r['report']['observed_findings'],2)
        self.assertEqual(r['market_replay']['available_ms'],END+200)
        self.assertEqual(r['risk_firewall_status'],'NOT_EVALUATED')
        self.assertFalse(r['grants_execution_authority'])

    def test_stored_context_removed(self):
        funding(self.obs['brief']); self.ctx={}
        r=self.run_review()['report']
        self.assertEqual(next(x for x in r['findings'] if x['check']=='FUNDING')['state'],'MISSING_CONTEXT')

    def test_stale_and_missing(self):
        self.obs['fresh']=False
        self.assertEqual(self.run_review()['state'],'NO_FRESH_VERIFIED_OBSERVATION')
        self.assertEqual(review_indexed(None,'BTCUSDT',NOW,object())['state'],'NO_INDEXED_OBSERVATION')

    def test_failed_verifier(self):
        def fail(*a): raise ValueError('checksum')
        self.ca.verify_observation=fail
        self.assertEqual(self.run_review()['state'],'VERIFICATION_UNAVAILABLE')

    def test_publication_cutoff(self):
        self.obs['available_ms']=NOW+1
        self.assertEqual(self.run_review()['state'],'VERIFICATION_UNAVAILABLE')

    def test_snapshot_complete(self):
        d=self.run_review(side='BUY',target_quote_usdt=1000)['depth_scenario']
        self.assertEqual(d['state'],'SNAPSHOT_COMPLETE')
        self.assertEqual(d['mid_deviation_bps'],'10')
        self.assertIsNone(d['realized_slippage_bps'])

    def test_incomplete_snapshot(self):
        self.ctx=context(False)
        d=self.run_review(side='SELL',target_quote_usdt=1000)['depth_scenario']
        self.assertEqual(d['state'],'SNAPSHOT_INSUFFICIENT_DEPTH')
        self.assertIsNone(d['mid_deviation_bps'])

    def test_stale_depth_and_mismatched_walk(self):
        self.ctx['facts']['depth']['valid_until_ms']=NOW-1
        self.assertEqual(self.run_review(side='BUY',target_quote_usdt=100)['depth_scenario']['state'],'UNAVAILABLE')
        self.ctx=context();self.ctx['facts']['depth']['liquidity']['evidence_id']='e'*64
        self.assertEqual(self.run_review(side='BUY',target_quote_usdt=100)['depth_scenario']['state'],'UNAVAILABLE')

    def test_no_interpolation(self):
        for target in (150,100.0,True,100000):
            with self.assertRaises(ValueError): self.run_review(side='BUY',target_quote_usdt=target)

    def test_wrong_context_cutoff(self):
        self.ctx['as_of_ms']=NOW+1
        self.assertEqual(self.run_review(side='BUY',target_quote_usdt=100)['depth_scenario']['state'],'UNAVAILABLE')

    def test_no_mutation(self):
        before=copy.deepcopy((self.obs,self.ctx));self.run_review(side='BUY',target_quote_usdt=100)
        self.assertEqual((self.obs,self.ctx),before)


if __name__ == '__main__': unittest.main()
