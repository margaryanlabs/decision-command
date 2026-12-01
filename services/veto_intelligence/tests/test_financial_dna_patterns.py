from dataclasses import replace
from datetime import timedelta
import unittest
from test_financial_dna import C, NOW, fixture
from veto_intelligence.financial_dna import ClosedObservation
from veto_intelligence.personal_edge import BehavioralObservation
from veto_intelligence.financial_dna_patterns import review_patterns


def paired(days=42):
    rows=[]
    for d in range(days):
        t=NOW-timedelta(days=d+1)
        for exposed in (False, True):
            o=BehavioralObservation('a','acct',f'{d}-{exposed}','secret','TREND',3 if exposed else 1,
                                    2 if exposed else 1,-1,0,2 if exposed else 0,-1 if exposed else 1,10)
            rows.append(ClosedObservation(o,t,t+timedelta(minutes=1),t+timedelta(minutes=2),True))
    return rows


class PatternsTests(unittest.TestCase):
    def call(self, rows=None, consents=(C,C), owner='a'):
        self.calls=[];self.reads=0;it=iter(consents)
        def consent(*args):
            self.calls.append(args);return next(it)
        def load(*args):
            self.reads+=1;return paired() if rows is None else rows
        return review_patterns(principal_id=owner,account_id='acct',now=NOW,load_consent=consent,load=load)

    def test_fixed_contrasts(self):
        r=self.call();self.assertEqual(r['state'],'DESCRIPTIVE_ONLY');self.assertEqual(len(r['patterns']),3)
        for p in r['patterns']:
            self.assertEqual(p['matched_days'],42);self.assertEqual(p['mean_daily_difference_r'],-2)
            self.assertEqual(p['leave_one_week_out_range_r'],[-2,-2])
        self.assertEqual(self.calls,[('a','acct'),('a','acct')]);self.assertEqual(self.reads,1)

    def test_order_independence(self):
        self.assertEqual(self.call(),self.call(list(reversed(paired()))))

    def test_unmatched_days_excluded(self):
        rows=paired();rows.pop(1);p=self.call(rows)['patterns'][0]
        self.assertEqual(p['matched_days'],41);self.assertEqual(p['excluded_unmatched_days'],1)
        self.assertEqual(p['mean_daily_difference_r'],-2)

    def test_sparse_sample(self):
        for rows in ([],paired(29),fixture(30)):
            r=self.call(rows);self.assertEqual(r['state'],'INSUFFICIENT_MATCHED_SAMPLE')
            self.assertTrue(all(p['mean_daily_difference_r'] is None for p in r['patterns']))

    def test_revoked_before_load(self):
        self.assertEqual(self.call(consents=(replace(C,revoked=True),))['state'],'CONSENT_UNAVAILABLE')
        self.assertEqual(self.reads,0)

    def test_revoked_after_load(self):
        r=self.call(consents=(C,replace(C,revoked=True)));self.assertEqual(r['state'],'CONSENT_UNAVAILABLE')
        self.assertIsNone(r['patterns']);self.assertEqual(self.reads,1)

    def test_wrong_owner(self):
        self.assertEqual(self.call(owner='b')['state'],'CONSENT_UNAVAILABLE');self.assertEqual(self.reads,0)

    def test_bad_rows(self):
        rows=paired();rows[0]=replace(rows[0],available_at=NOW+timedelta(seconds=1))
        self.assertEqual(self.call(rows)['state'],'DATA_UNAVAILABLE')

    def test_week_sensitivity(self):
        rows=paired();rows[1]=replace(rows[1],observation=replace(rows[1].observation,realized_r=41))
        p=self.call(rows)['patterns'][0];self.assertEqual(p['mean_daily_difference_r'],-1)
        lo,hi=p['leave_one_week_out_range_r'];self.assertEqual(lo,-2);self.assertGreater(hi,-1)

    def test_no_authority_or_private_labels(self):
        r=self.call();self.assertNotIn('secret',str(r));self.assertFalse(r['training_performed'])
        self.assertFalse(r['grants_execution_authority']);self.assertEqual(r['decision'],'WAIT')


if __name__=='__main__':unittest.main()
