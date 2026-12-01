import copy
import unittest
from datetime import datetime, UTC
from veto_research.blind_spot import analyze, CHECKS
from veto_research.financial_reasoning import STEP

END = 1800000000000 // STEP * STEP
NOW = END + 1000
SCOPE = {'instrument':'BTCUSDT','venue':'binance_us','market_type':'spot','quote':'USDT','timeframe':'1h'}


def brief():
    return {'version':'market-brief-v1','mode':'RULE_BASED','decision':'WAIT','context':SCOPE.copy(),
            'evidence':{**SCOPE,'id':'a'*64,'quality':'VALIDATED_CLOSED_CONTIGUOUS','observation_time_ms':END,'ingestion_time_ms':END+100},
            'facts':{'close':100,'range_low_24h':90,'range_high_24h':110,'return_1h_pct':1,'last_complete_4h_return_pct':2,'return_24h_pct':3},
            'timeframe_alignment':'ALIGNED','hypothesis':{'direction':'UP','status':'UNPROVEN','confirmation':{'metric':'closed_price','operator':'>','threshold':110},'invalidation':{'metric':'closed_price','operator':'<','threshold':90}}}


def row(report, key):
    return next(x for x in report['findings'] if x['check'] == key)


def regime(b):
    b['market_regime'] = {'version':'closed-bar-regime-v1','evidence_id':'a'*64,'observed_ms':END,'decision':'WAIT','grants_execution_authority':False,'trend':'TREND_DOWN','volatility_state':'EXPANDING','volatility_ratio':2.0}
    return b['market_regime']


def funding(b):
    r = {'scope':{'instrument':'BTCUSDT','venue':'binance','market':'usdm_perpetual','quote':'USDT'},'source':'funding','decision':'WAIT','grants_execution_authority':False,'evidence_id':'b'*64,'captured_ms':NOW-1,'valid_until_ms':NOW+1}
    b['microstructure_context'] = {'version':'microstructure-context-v1','symbol':'BTCUSDT','decision':'WAIT','grants_execution_authority':False,'used_for_hypothesis':False,'facts':{'funding':r}}
    return r


def cross(b):
    p = {'left':'BTCUSDT','right':'ETHUSDT','left_evidence_id':'a'*64,'right_evidence_id':'c'*64,'left_available_ms':END+100,'right_available_ms':END+200,'windows':[{'hours':24,'samples':24,'start_ms':END-24*STEP,'end_ms':END,'correlation':0.8,'relative_return_pp':2},{'hours':48}]}
    b['cross_market_context'] = {'version':'cross-market-v1','anchor':'BTCUSDT','observed_ms':END,'as_of_ms':NOW,'venue':'binance_us','market_type':'spot','quote':'USDT','timeframe':'1h','decision':'WAIT','causal_attribution':False,'used_for_hypothesis':False,'grants_execution_authority':False,'pairs':[p]}
    return p


def macro(b):
    r = {'source':'treasury_yields','quality':'VALIDATED_SOURCE_SCHEMA','evidence_id':'d'*64,'captured_ms':END,'available_at_ms':END,'observation_period':datetime.fromtimestamp(END/1000,UTC).date().isoformat()}
    b['global_context'] = {'version':'global-context-v1','causal_attribution':False,'as_of_ms':END+100,'facts':{'treasury_yields':r}}
    return r


class BlindSpotTests(unittest.TestCase):
    def test_complete_inventory_no_false_alert(self):
        r=analyze(brief(),NOW)
        self.assertEqual(set(CHECKS),{x['check'] for x in r['findings']})
        self.assertEqual(len(r['findings']),15)
        self.assertEqual(r['observed_findings'],0)
        self.assertEqual(r['not_assessed'],5)
        self.assertEqual(r['missing_context'],7)
        self.assertTrue(all(x['acknowledgement']=='UNKNOWN' for x in r['findings']))
        self.assertTrue(all(x['why'] and x['alternative'] and x['next_check'] for x in r['findings']))

    def test_timeframe_conflict(self):
        b=brief();b['facts']['last_complete_4h_return_pct']=-2;b['timeframe_alignment']='CONFLICT'
        r=analyze(b,NOW);self.assertEqual(row(r,'TIMEFRAME')['state'],'OBSERVED_DISAGREEMENT');self.assertEqual(r['observed_findings'],1)

    def test_regime_and_volatility(self):
        b=brief();regime(b);r=analyze(b,NOW)
        self.assertEqual(row(r,'REGIME')['state'],'OBSERVED_DISAGREEMENT')
        self.assertEqual(row(r,'VOLATILITY')['state'],'OBSERVED_CHANGE');self.assertEqual(r['observed_findings'],2)

    def test_invalid_regime_identity(self):
        b=brief();regime(b)['evidence_id']='b'*64;r=analyze(b,NOW)
        self.assertEqual(row(r,'REGIME')['state'],'MISSING_CONTEXT');self.assertEqual(r['observed_findings'],0)

    def test_invalid_volatility(self):
        for value in (float('nan'),-2,True,0.9):
            b=brief();regime(b)['volatility_ratio']=value
            self.assertEqual(row(analyze(b,NOW),'VOLATILITY')['state'],'MISSING_CONTEXT')

    def test_funding_context_only(self):
        b=brief();funding(b);r=analyze(b,NOW)
        self.assertEqual(row(r,'FUNDING')['state'],'CONTEXT_ONLY');self.assertEqual(r['observed_findings'],0)
        self.assertEqual(row(r,'FUNDING')['evidence_ids'],['b'*64])

    def test_stale_future_and_wrong_market(self):
        for field,value in [('valid_until_ms',NOW-1),('captured_ms',NOW+1),('scope',{**SCOPE})]:
            b=brief();funding(b)[field]=value
            self.assertEqual(row(analyze(b,NOW),'FUNDING')['state'],'MISSING_CONTEXT')

    def test_cross_market_scope_and_anchor(self):
        b=brief();p=cross(b);r=analyze(b,NOW)
        self.assertEqual(row(r,'CORRELATION')['state'],'CONTEXT_ONLY');self.assertEqual(r['observed_findings'],0)
        p['left_evidence_id']='e'*64
        self.assertEqual(row(analyze(b,NOW),'CORRELATION')['state'],'MISSING_CONTEXT')

    def test_macro_asof(self):
        b=brief();p=macro(b)
        self.assertEqual(row(analyze(b,NOW),'MACRO')['state'],'CONTEXT_ONLY')
        p.update(captured_ms=NOW+1,available_at_ms=NOW+1)
        self.assertEqual(row(analyze(b,NOW),'MACRO')['state'],'MISSING_CONTEXT')

    def test_acknowledgement_not_behavior(self):
        r=analyze(brief(),NOW,considered=['TIMEFRAME'])
        self.assertEqual(row(r,'TIMEFRAME')['acknowledgement'],'ACKNOWLEDGED')
        self.assertEqual(row(r,'FUNDING')['acknowledgement'],'NOT_DECLARED')
        for bad in ('TIMEFRAME',['UNKNOWN'],['TIMEFRAME','TIMEFRAME'],[{}]):
            with self.assertRaises(ValueError):analyze(brief(),NOW,considered=bad)

    def test_fail_closed_base(self):
        with self.assertRaises(ValueError):analyze(brief(),END-1)
        with self.assertRaises(ValueError):analyze(brief(),END+2*STEP)
        b=brief();b['decision']='BUY'
        with self.assertRaises(ValueError):analyze(b,NOW)

    def test_determinism_and_no_authority(self):
        b=brief();regime(b);funding(b);cross(b);macro(b);before=copy.deepcopy(b)
        a=analyze(b,NOW);self.assertEqual(a,analyze(b,NOW));self.assertEqual(b,before)
        self.assertFalse(a['source_replay_verified_here']);self.assertFalse(a['grants_execution_authority'])
        self.assertEqual(a['risk_firewall_status'],'NOT_EVALUATED');self.assertEqual(a['decision'],'WAIT')
        self.assertIsNone(a['probability']);self.assertIsNone(a['expected_value'])


if __name__=='__main__':unittest.main()
