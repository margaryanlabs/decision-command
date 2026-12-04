"""Offline lifecycle-to-agent boundary regression, with synthetic observations."""
import copy
import unittest
from veto_research import financial_memory as fm
from veto_research.market import canonical, digest
from veto_research.agent_evidence import check_common, reconcile_common

STEP=fm.STEP
END=1800000000000//STEP*STEP
SCOPE={'instrument':'BTCUSDT','venue':'binance_us','market_type':'spot','quote':'USDT','timeframe':'1h'}


def observation(hour, close=100, direction='UP'):
    t=END+hour*STEP
    e={**SCOPE,'observation_time_ms':t,'ingestion_time_ms':t+100,'quality':'VALIDATED_CLOSED_CONTIGUOUS'}
    rule=lambda op,price:{'metric':'closed_price','operator':op,'threshold':price}
    confirm,invalidate=(rule('>',close+10),rule('<',close-10)) if direction=='UP' else (rule('<',close-10),rule('>',close+10)) if direction=='DOWN' else (None,None)
    return {'kind':'VETO_MARKET_BRIEF','version':'market-brief-v1','mode':'RULE_BASED','decision':'WAIT','context':dict(SCOPE),'evidence':{**e,'id':digest(canonical(e))},'facts':{'close':close},'hypothesis':{'kind':'DIRECTIONAL_CONTINUATION','status':'UNPROVEN','direction':direction,'expires_ms':t+24*STEP,'confirmation':confirm,'invalidation':invalidate}}


def step(current, previous=None, available=None):
    current['financial_memory']=fm.advance(current,previous,previous_available_ms=available)
    fm.validate_checkpoint(current)
    return current


def sections(brief):
    e=brief['evidence']; observed=e['observation_time_ms']; cutoff=e['ingestion_time_ms']+100
    base={'state':'OBSERVED','evidence_id':e['id'],'artifact_id':digest(canonical(brief)), 'observed_ms':observed,'available_ms':cutoff}
    rows=[{'tool':'market','payload':{**base,'decision':'WAIT'}},{'tool':'challenge','payload':{**base,'decision':'WAIT','risk_authority':False}},{'tool':'memory','payload':{**base,'quality_claim':'NOT_ESTABLISHED'}}]
    for item in rows: check_common(item['tool'],item['payload'],cutoff)
    return rows


class LifecycleTests(unittest.TestCase):
    def test_72_hours_bounded_and_expiry(self):
        prior=None
        for hour in range(72):
            prior=step(observation(hour),prior)
            m=prior['financial_memory']
            self.assertEqual(len(m['active']),min(hour+1,24))
            self.assertEqual(m['counts_now']['EXPIRED_UNRESOLVED'],int(hour>=24))
            self.assertTrue(all(r['payload']['state']=='OBSERVED' for r in reconcile_common(sections(prior))))

    def test_first_hit_once_for_both_directions(self):
        for direction,price in [('UP',111),('DOWN',89)]:
            a=step(observation(0,direction=direction))
            b=step(observation(1,price),a)
            self.assertEqual(b['financial_memory']['counts_now']['CONFIRMED_CONDITION'],1)
            c=step(observation(2,price),b)
            self.assertNotIn(a['evidence']['id'],[r['origin_evidence_id'] for r in c['financial_memory']['resolved_now']])

    def test_gap_and_late_publication(self):
        a=step(observation(0))
        for hour,available in [(3,None),(1,END+STEP)]:
            b=step(observation(hour,120),a,available)
            self.assertEqual(b['financial_memory']['counts_now']['INCONCLUSIVE_GAP'],1)
            self.assertEqual(len(b['financial_memory']['active']),1)
            step(observation(hour+1),b)

    def test_legacy_and_flat(self):
        b=step(observation(5,direction='FLAT'),observation(0))
        self.assertEqual(b['financial_memory']['counts_now']['NO_DIRECTION'],1)
        self.assertEqual(b['financial_memory']['active'],[])
        self.assertIsNone(b['financial_memory']['previous_memory_evidence_id'])
        step(observation(6),b)

    def test_mixed_memory_snapshot_rejected(self):
        a=step(observation(0)); b=step(observation(1),a)
        rows=sections(b); rows[2]=sections(a)[2]
        self.assertTrue(all(x['payload']=={'state':'UNAVAILABLE'} for x in reconcile_common(rows)))

    def test_future_previous_completion_rejected(self):
        a=step(observation(0)); b=observation(1)
        with self.assertRaises(ValueError):
            fm.advance(b,a,previous_available_ms=b['evidence']['ingestion_time_ms']+1)

    def test_forged_future_checkpoint_completion_rejected(self):
        a=step(observation(0)); b=step(observation(1),a,END+STEP)
        broken=copy.deepcopy(b)
        broken['financial_memory']['previous_completion_ms']=b['evidence']['ingestion_time_ms']+1
        with self.assertRaises(ValueError): fm.validate_checkpoint(broken)


if __name__=='__main__': unittest.main()
