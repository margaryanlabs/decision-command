import copy
import unittest
from unittest.mock import patch
from veto_research import hypothesis_cohort as hc
from veto_research.hypothesis_book import digest
from veto_research.blind_spot_history import summarize, configured

END = 1800000000000 // hc.DAY * hc.DAY
CUTOFF = END + hc.STEP + 100
SYMBOL = 'BTCUSDT'
SCOPE = {'instrument':SYMBOL,'venue':'binance_us','market_type':'spot','quote':'USDT','timeframe':'1h'}


def fixture(days=3):
    p = hc.plan(SYMBOL,CUTOFF,days)
    rows = [{'observed_ms':t,'available_ms':t+1,'close':100,'direction':'UP'}
            for t in range(p['cases'][0]['origin_ms'],END+hc.STEP,hc.STEP)]
    def verify(row,symbol,cutoff,objects):
        if row.get('bad'): raise ValueError('synthetic invalid artifact')
        t = row['observed_ms']; eid = f'{t:064x}'
        b = {'version':'hypothesis-book-v1','scope':SCOPE,'evidence_id':eid,'origin_ms':t,
             'known_at_ms':t+1,'expires_ms':t+hc.DAY,'low':90,'high':110,
             'primary_direction':row['direction'],'decision':'WAIT','grants_execution_authority':False}
        b['book_id'] = digest(b)
        return {'brief':{'context':SCOPE,'facts':{'close':row['close']},'evidence':{'id':eid},'hypothesis_book':b},
                'available_ms':row['available_ms']}
    return p,rows,verify


def result():
    p,rows,v = fixture(); rows[1]['close']=89; rows[24]['direction']='FLAT'; rows[49]['close']=111
    return hc.review(p,rows,None,v)


class HistoryTests(unittest.TestCase):
    def test_mismatch_and_abstention(self):
        r=summarize(result(),SYMBOL,CUTOFF,3)
        self.assertEqual(r['state'],'DESCRIPTIVE_ONLY');self.assertEqual(r['scheduled_cases'],3)
        self.assertEqual(r['resolved_directional'],2);self.assertEqual(r['preferred_matches'],1)
        self.assertEqual(r['counts']['RESOLVED_ABSTAINED'],1)
        self.assertEqual([x['observed'] for x in r['scenario_mismatches']],['DOWN_FIRST'])

    def test_missing_origin_not_failure(self):
        p,rows,v=fixture(1);r=summarize(hc.review(p,rows[1:],None,v),SYMBOL,CUTOFF,1)
        self.assertEqual(r['state'],'NOT_SCORED');self.assertEqual(r['counts']['MISSING_ORIGIN'],1)
        self.assertEqual(r['scenario_mismatches'],[])

    def test_no_exit_is_mismatch_not_loss(self):
        p,rows,v=fixture(1);r=summarize(hc.review(p,rows,None,v),SYMBOL,CUTOFF,1)
        self.assertEqual(r['scenario_mismatches'][0]['observed'],'NO_EXIT')
        self.assertNotIn('pnl',r)

    def test_late_backfill_not_scored(self):
        p,rows,v=fixture(2);rows[1]['available_ms']=p['cases'][0]['cutoff_ms']+1
        r=summarize(hc.review(p,rows,None,v),SYMBOL,CUTOFF,2)
        self.assertEqual(r['counts']['INCONCLUSIVE_GAP'],1);self.assertEqual(r['resolved_directional'],1)

    def test_wrong_scope_or_cutoff(self):
        for s,t in [('ETHUSDT',CUTOFF),(SYMBOL,CUTOFF+1)]:
            self.assertEqual(summarize(result(),s,t,3)['state'],'UNAVAILABLE')

    def test_tampered_receipt(self):
        r=result();r['results'][0]['replay']['winner']='UP_FIRST'
        self.assertEqual(summarize(r,SYMBOL,CUTOFF,3)['state'],'UNAVAILABLE')
        r['results_hash']=digest(r['results'])
        self.assertEqual(summarize(r,SYMBOL,CUTOFF,3)['state'],'UNAVAILABLE')

    def test_count_mismatch(self):
        r=result();r['preferred_matches']=99
        self.assertEqual(summarize(r,SYMBOL,CUTOFF,3)['state'],'UNAVAILABLE')

    def test_configured_delegates(self):
        with patch.object(hc,'configured',return_value=result()) as loader:
            r=configured('session','actor',SYMBOL,CUTOFF,3)
            loader.assert_called_once_with('session','actor',SYMBOL,CUTOFF,3)
            self.assertEqual(r['state'],'DESCRIPTIVE_ONLY')
        with patch.object(hc,'configured',side_effect=RuntimeError('unavailable')):
            self.assertEqual(configured('session','actor',SYMBOL,CUTOFF,3)['state'],'UNAVAILABLE')

    def test_no_authority_or_mutation(self):
        receipt=result();before=copy.deepcopy(receipt);r=summarize(receipt,SYMBOL,CUTOFF,3)
        self.assertEqual(receipt,before);self.assertEqual(r['decision'],'WAIT')
        self.assertFalse(r['grants_execution_authority']);self.assertEqual(r['predictive_skill'],'NOT_ESTABLISHED')


if __name__=='__main__':unittest.main()
