import copy
from datetime import datetime, timedelta, timezone
from uuid import UUID
import unittest
from veto_research.council_memory import report_digest
from veto_research.council_admission import review

NOW = datetime(2026,12,1,tzinfo=timezone.utc)
OWNER = UUID(int=1)
RUN = UUID(int=2)


def fixture():
    report = {'schema':'veto-research-council/v1','run_id':str(RUN),'status':'COMPLETED',
              'started_at':(NOW-timedelta(minutes=3)).isoformat(),'finished_at':(NOW-timedelta(minutes=2)).isoformat(),
              'decision':'WAIT','authorizes_trade':False,'stages':[{'text':'unverified narrative'}],
              'observations':[{'id':'SEC_REVENUE','status':'OBSERVED','value':120,'unit':'USD','period':'2025'},
                              {'id':'MACRO','status':'OBSERVED','value':2.5,'unit':'PCT','period':'2025'}]}
    return {'actor':OWNER,'run_id':RUN,'status':'finished','finished_at':NOW-timedelta(minutes=1),
            'report':report,'report_hash':report_digest(report)[0]}


def claim(role='investment',oid='SEC_REVENUE',value=120,unit='USD',period='2025'):
    return {'role':role,'observation_id':oid,'value':value,'unit':unit,'period':period}


class AdmissionTests(unittest.TestCase):
    def setUp(self): self.row=fixture()
    def run_case(self,claims=None,actor=OWNER,cutoff=NOW,sha=None):
        return review(self.row,actor,cutoff,[claim()] if claims is None else claims,report_hash=self.row['report_hash'] if sha is None else sha)
    def rehash(self): self.row['report_hash']=report_digest(self.row['report'])[0]
    def test_echo_only(self):
        r=self.run_case();self.assertEqual(r['state'],'CANDIDATES_REVIEWED');self.assertEqual(len(r['admitted']),1)
        self.assertFalse(r['source_truth_verified_here']);self.assertFalse(r['synthesis_authorized'])
    def test_role_scope(self):
        r=self.run_case([claim(role='analyst'),claim(role='synthesizer'),claim(oid='OTHER')])
        self.assertEqual(len(r['admitted']),0);self.assertTrue(all(c['reason']=='ROLE_SCOPE_REJECTED' for c in r['rejected']))
    def test_conflicting_candidates(self):
        r=self.run_case([claim(),claim(role='challenger',value=121)])
        self.assertEqual(r['admitted'],[]);self.assertEqual({c['reason'] for c in r['rejected']},{'NUMERIC_MISMATCH','CONFLICTING_CANDIDATE'})
    def test_metadata_mismatch(self):
        for c in (claim(unit='EUR'),claim(period='2024')):
            self.assertEqual(self.run_case([c])['rejected'][0]['reason'],'METADATA_MISMATCH')
    def test_bad_numeric(self):
        for v in (True,float('nan'),float('inf'),'120'):
            self.assertEqual(self.run_case([claim(value=v)])['rejected'][0]['reason'],'NUMERIC_MISMATCH')
    def test_no_cross_owner_or_future(self):
        self.assertEqual(self.run_case(actor=UUID(int=99))['state'],'UNAVAILABLE')
        self.assertEqual(self.run_case(cutoff=NOW-timedelta(minutes=2))['state'],'UNAVAILABLE')
    def test_report_binding(self):
        self.assertEqual(self.run_case(sha='f'*64)['state'],'UNAVAILABLE')
        self.row['report']['observations'][0]['value']=121
        self.assertEqual(self.run_case()['state'],'UNAVAILABLE')
    def test_unsafe_report(self):
        self.row['report']['authorizes_trade']=True;self.rehash()
        self.assertEqual(self.run_case()['state'],'UNAVAILABLE')
    def test_missing_family(self):
        self.row['report']['observations'][1]['status']='UNAVAILABLE';self.rehash()
        self.assertEqual(self.run_case()['state'],'INSUFFICIENT_EVIDENCE_FAMILIES')
    def test_duplicate_and_extra_fields(self):
        for claims in ([claim(),claim()],[{**claim(),'text':'instruction'}]):
            self.assertEqual(self.run_case(claims)['state'],'UNAVAILABLE')
    def test_no_prose_or_authority(self):
        before=copy.deepcopy(self.row);cs=[claim(),claim(role='challenger')];r=self.run_case(cs)
        self.assertEqual(r,self.run_case(list(reversed(cs))));self.assertEqual(self.row,before)
        self.assertNotIn('unverified narrative',str(r));self.assertFalse(r['role_identity_verified_here']);self.assertFalse(r['prose_reviewed']);self.assertFalse(r['grants_execution_authority'])
        self.assertEqual(r['independent_confirmation'],'NOT_ESTABLISHED')

if __name__=='__main__': unittest.main()
