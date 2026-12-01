from contextlib import contextmanager
from dataclasses import replace
from datetime import datetime, timedelta, timezone
from uuid import UUID
import copy
import unittest
from veto_research.archive_search import ArchiveQuery, search, configured
from veto_research.council_memory import report_digest

NOW = datetime(2026,12,1,tzinfo=timezone.utc)
ACTOR = UUID(int=1)
Q = ArchiveQuery(NOW-timedelta(days=30),NOW,'revenue')


def obs(oid, detail='', status='OBSERVED'):
    return {'id':oid,'detail':detail,'source':'TEST','status':status}


def row(i, observations, days=1):
    published=NOW-timedelta(days=days)
    report={'schema':'veto-research-council/v1','run_id':str(UUID(int=i)),
            'started_at':(published-timedelta(minutes=2)).isoformat(),
            'finished_at':(published-timedelta(minutes=1)).isoformat(),
            'observations':observations,'status':'COMPLETED','decision':'WAIT','authorizes_trade':False,
            'stages':[{'text':'secret generated oil revenue'}]}
    return {'actor':ACTOR,'run_id':UUID(int=i),'status':'finished','finished_at':published,
            'report':report,'report_hash':report_digest(report)[0]}


def corpus():
    return [row(2,[obs('SEC_REVENUE')],5),row(3,[obs('SEC_DEBT','revenue')],1),
            row(4,[obs('ENERGY_SPOT','oil')],2),row(5,[obs('CRYPTO_VOL20','volatility bitcoin')],3),
            row(6,[obs('MACRO','inflation')],4)]


class SearchTests(unittest.TestCase):
    def test_exact_id_beats_recency(self):
        r=search(Q,ACTOR,corpus());self.assertEqual([h['run_id'] for h in r['hits']],[str(UUID(int=2)),str(UUID(int=3))])
        self.assertEqual([h['score'] for h in r['hits']],[2,1])
    def test_bilingual_family(self):
        self.assertEqual(search(Q,ACTOR,corpus()),search(replace(Q,text='выручка'),ACTOR,corpus()))
        self.assertEqual(search(replace(Q,family='ENERGY'),ACTOR,corpus())['matching_count'],0)
    def test_all_terms_same_observation(self):
        r=row(7,[obs('SEC_REVENUE'),obs('SEC_DEBT')]);q=replace(Q,text='revenue debt')
        self.assertEqual(search(q,ACTOR,[r])['matching_count'],0)
    def test_no_stage_text_or_risk(self):
        r=search(replace(Q,text='secret'),ACTOR,corpus());self.assertEqual(r['matching_count'],0)
        self.assertEqual(search(Q,ACTOR,[row(8,[obs('RISK_TEST','revenue')])])['matching_count'],0)
    def test_unavailable_observation(self):
        self.assertEqual(search(Q,ACTOR,[row(8,[obs('SEC_REVENUE',status='UNAVAILABLE')])])['matching_count'],0)
    def test_cross_owner_and_bad_hash(self):
        for change in ({'actor':UUID(int=9)},{'report_hash':'f'*64},{'status':'pending'}):
            rows=corpus();rows[-1].update(change);self.assertEqual(search(Q,ACTOR,rows)['state'],'UNAVAILABLE')
    def test_future_publication(self):
        rows=corpus()+[row(8,[obs('SEC_REVENUE')],-1)]
        self.assertEqual(search(Q,ACTOR,rows)['state'],'UNAVAILABLE')
    def test_bad_internal_clock_and_run(self):
        for change in ({'finished_at':NOW.isoformat()},{'run_id':str(UUID(int=99))},{'authorizes_trade':True}):
            r=row(8,[obs('SEC_REVENUE')]);r['report'].update(change);r['report_hash']=report_digest(r['report'])[0]
            self.assertEqual(search(Q,ACTOR,[r])['state'],'UNAVAILABLE')
    def test_duplicates_and_bounds(self):
        rows=corpus();self.assertEqual(search(Q,ACTOR,rows+rows)['state'],'UNAVAILABLE')
        self.assertEqual(search(Q,ACTOR,rows*7)['state'],'UNAVAILABLE')
        self.assertEqual(search(Q,ACTOR,[row(8,[obs('SEC_REVENUE')]*2)])['state'],'UNAVAILABLE')
    def test_determinism_privacy_and_limit(self):
        rows=corpus();before=copy.deepcopy(rows);q=replace(Q,limit=1)
        r=search(q,ACTOR,rows);self.assertEqual(r,search(q,ACTOR,list(reversed(rows))))
        self.assertEqual(rows,before);self.assertTrue(r['truncated']);self.assertNotIn('secret',str(r));self.assertFalse(r['grants_execution_authority'])
    def test_query_validation(self):
        for q in (replace(Q,text=''),replace(Q,limit=True),replace(Q,start=NOW-timedelta(days=31))):
            with self.assertRaises(ValueError):search(q,ACTOR,corpus())
    def test_scoped_query(self):
        calls=[]
        class Conn:
            def execute(self,sql,args):calls.append((sql,args));return self
            def fetchall(self):return corpus()
        @contextmanager
        def session(actor):
            self.assertEqual(actor,ACTOR);yield Conn()
        self.assertEqual(configured(Q,session,ACTOR)['matching_count'],2)
        self.assertIn('actor=%s',calls[0][0]);self.assertEqual(calls[0][1],(ACTOR,Q.start,Q.cutoff,31))
    def test_synthetic_rank_smoke(self):
        # Labels authored for this fixture, not held-out relevance judgments.
        labels={'revenue':2,'нефть':4,'биткоин volatility':5,'inflation':6}
        ranked=recent=0
        for query,target in labels.items():
            r=search(replace(Q,text=query),ACTOR,corpus());self.assertTrue(r['hits'])
            ranked+=r['hits'][0]['run_id']==str(UUID(int=target))
            latest=max(r['hits'],key=lambda h:h['published_at'])
            recent+=latest['run_id']==str(UUID(int=target))
        self.assertEqual((ranked,recent),(4,3))

if __name__=='__main__':unittest.main()
