import copy
import unittest
from datetime import timedelta
from uuid import UUID
from test_council_admission import NOW, OWNER, fixture, claim
from veto_research.council_memory import report_digest
from veto_research.council_synthesis import synthesize


class SynthesisTests(unittest.TestCase):
    def setUp(self):
        self.row = fixture()
        self.row['report']['stages'] = [dict(role=r,status='COMPLETED',response_id=r+'-id',text='unverified prose')
                                        for r in ('analyst','challenger','investment','synthesizer')]
        self.rehash()

    def rehash(self): self.row['report_hash'] = report_digest(self.row['report'])[0]

    def envelope(self, role, claims, status='SUBMITTED'):
        e = dict(role=role,run_id=str(self.row['run_id']),report_hash=self.row['report_hash'],
                 response_id=role+'-id',status=status,claims=claims)
        return {**e,'envelope_hash':report_digest(e)[0]}

    def run_case(self, envelopes, actor=OWNER, cutoff=NOW):
        return synthesize(self.row,actor,cutoff,envelopes,report_hash=self.row['report_hash'])

    def complete(self):
        return [self.envelope('analyst',[claim('analyst','MACRO',2.5,'PCT')]),
                self.envelope('challenger',[claim('challenger')]),self.envelope('investment',[claim()])]

    def test_reference_dedup_and_coverage(self):
        r=self.run_case(self.complete());self.assertEqual(r['state'],'REFERENCE_SYNTHESIS')
        self.assertEqual(len(r['references']),2);self.assertEqual(r['uncovered_observations'],0)
        sec=next(x for x in r['references'] if x['observation_id']=='SEC_REVENUE')
        self.assertEqual(sec['matching_roles'],['challenger','investment']);self.assertEqual(sec['value'],120)

    def test_abstention_and_missing(self):
        r=self.run_case([self.envelope('investment',[claim()]),self.envelope('challenger',[],'ABSTAINED')])
        self.assertEqual(r['state'],'PARTIAL_REFERENCE_SYNTHESIS');self.assertEqual(r['uncovered_observations'],1)
        self.assertEqual({x['role']:x['state'] for x in r['roles']},{'analyst':'MISSING_ENVELOPE','challenger':'ABSTAINED','investment':'SUBMITTED'})

    def test_missing_stage(self):
        self.row['report']['stages'][0]['status']='BLOCKED';self.rehash()
        r=self.run_case([self.envelope('investment',[claim()])]);self.assertEqual(r['roles'][0]['state'],'STAGE_NOT_COMPLETED')
        self.assertEqual(self.run_case(self.complete())['state'],'UNAVAILABLE')

    def test_disagreement_quarantine(self):
        r=self.run_case([self.envelope('investment',[claim()]),self.envelope('challenger',[claim('challenger',value=121)])])
        self.assertEqual(r['state'],'NO_ADMITTED_REFERENCES');self.assertEqual(r['references'],[])
        self.assertEqual({x['reason'] for x in r['disagreements']},{'NUMERIC_MISMATCH','CONFLICTING_CANDIDATE'})

    def test_no_envelope(self):
        r=self.run_case([]);self.assertEqual(r['state'],'NO_ADMITTED_REFERENCES');self.assertEqual(r['uncovered_observations'],2)

    def test_tampered_envelope(self):
        e=self.complete()[0];e['claims'][0]['value']=100
        self.assertEqual(self.run_case([e])['state'],'UNAVAILABLE')

    def test_wrong_response_or_report_even_rehashed(self):
        for k,v in [('response_id','wrong'),('report_hash','f'*64),('run_id',str(UUID(int=9)))]:
            e=self.complete()[0];e[k]=v;e['envelope_hash']=report_digest({x:y for x,y in e.items() if x!='envelope_hash'})[0]
            self.assertEqual(self.run_case([e])['state'],'UNAVAILABLE')

    def test_role_spoof_and_duplicate(self):
        e=self.envelope('investment',[claim('challenger')]);self.assertEqual(self.run_case([e])['state'],'UNAVAILABLE')
        e=self.complete()[0];self.assertEqual(self.run_case([e,e])['state'],'UNAVAILABLE')

    def test_wrong_owner_and_future_archive(self):
        self.assertEqual(self.run_case(self.complete(),actor=UUID(int=9))['state'],'UNAVAILABLE')
        self.assertEqual(self.run_case(self.complete(),cutoff=NOW-timedelta(minutes=2))['state'],'UNAVAILABLE')

    def test_incomplete_report(self):
        self.row['report']['status']='INCOMPLETE';self.rehash()
        self.assertEqual(self.run_case(self.complete())['state'],'PARTIAL_REFERENCE_SYNTHESIS')

    def test_duplicate_archived_response_id(self):
        self.row['report']['stages'][1]['response_id']='analyst-id';self.rehash()
        self.assertEqual(self.run_case([])['state'],'UNAVAILABLE')

    def test_order_integrity_no_authority(self):
        es=self.complete();before=copy.deepcopy((self.row,es));r=self.run_case(es)
        self.assertEqual(r,self.run_case(list(reversed(es))));self.assertEqual(before,(self.row,es))
        self.assertFalse(r['producer_authenticated_here']);self.assertFalse(r['synthesis_authorized']);self.assertFalse(r['grants_execution_authority'])
        self.assertNotIn('unverified prose',str(r));self.assertEqual(r['independent_confirmation'],'NOT_ESTABLISHED')

if __name__=='__main__':unittest.main()
