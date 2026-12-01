from dataclasses import replace
from datetime import datetime, timedelta, timezone
import unittest
from veto_intelligence.personal_edge import BehavioralObservation
from veto_intelligence.financial_dna import ReviewConsent, ClosedObservation, review, SCOPE

NOW = datetime(2026,12,1,tzinfo=timezone.utc)
C = ReviewConsent('a','acct',SCOPE,NOW-timedelta(days=60),NOW+timedelta(days=1),False)


def fixture(n=30, days=10):
    rows=[]
    for i in range(n):
        t=NOW-timedelta(days=days-i%days,hours=1)
        o=BehavioralObservation('a','acct',str(i),'secret-strategy','TREND',3,2,-1,0,2,1 if i%2 else -1,10)
        rows.append(ClosedObservation(o,t,t+timedelta(minutes=10),t+timedelta(minutes=11),True))
    return rows


class DNATests(unittest.TestCase):
    def call(self, rows=None, consent=C, owner='a', account='acct'):
        self.calls=[]
        def load(*args):
            self.calls.append(args)
            return fixture() if rows is None else rows
        return review(consent,principal_id=owner,account_id=account,now=NOW,load=load)

    def test_consent_before_load(self):
        for c in (None,replace(C,revoked=True),replace(C,scope='TRAINING'),replace(C,expires_at=NOW),replace(C,granted_at=NOW+timedelta(seconds=1))):
            self.assertEqual(self.call(consent=c)['state'],'CONSENT_UNAVAILABLE');self.assertEqual(self.calls,[])

    def test_wrong_owner_or_account(self):
        self.assertEqual(self.call(owner='b')['state'],'CONSENT_UNAVAILABLE');self.assertEqual(self.calls,[])
        self.assertEqual(self.call(account='other')['state'],'CONSENT_UNAVAILABLE');self.assertEqual(self.calls,[])

    def test_descriptive_summary(self):
        r=self.call();self.assertEqual(r['state'],'DESCRIPTIVE_ONLY');self.assertEqual(r['sample_size'],30)
        a=r['segments'][0];self.assertEqual(a['positive_r_share'],.5);self.assertEqual(a['mean_realized_r'],0);self.assertEqual(a['mean_net_return_bps'],10)
        self.assertEqual(self.calls[0],('a','acct',C.granted_at,NOW,501))

    def test_sample_and_days(self):
        for rows in ([],fixture(29),fixture(30,9)):
            r=self.call(rows);self.assertEqual(r['state'],'INSUFFICIENT_SAMPLE');self.assertIsNone(r['segments'][0]['mean_realized_r'])

    def test_cross_owner_data_rejected(self):
        rows=fixture();rows[0]=replace(rows[0],observation=replace(rows[0].observation,user_id='b'))
        self.assertEqual(self.call(rows)['state'],'DATA_UNAVAILABLE')

    def test_duplicate_and_overflow(self):
        rows=fixture();self.assertEqual(self.call(rows+[rows[0]])['state'],'DATA_UNAVAILABLE')
        self.assertEqual(self.call(fixture(501))['state'],'DATA_UNAVAILABLE')

    def test_future_and_preconsent(self):
        rows=fixture();rows[0]=replace(rows[0],available_at=NOW+timedelta(seconds=1))
        self.assertEqual(self.call(rows)['state'],'DATA_UNAVAILABLE')
        self.assertEqual(self.call(fixture(),consent=replace(C,granted_at=NOW-timedelta(days=1)))['state'],'DATA_UNAVAILABLE')

    def test_unverified_invalid(self):
        rows=fixture();rows[0]=replace(rows[0],outcome_verified=False)
        self.assertEqual(self.call(rows)['state'],'DATA_UNAVAILABLE')
        for x in (float('nan'),True,float('inf')):
            rows=fixture();rows[0]=replace(rows[0],observation=replace(rows[0].observation,realized_r=x))
            self.assertEqual(self.call(rows)['state'],'DATA_UNAVAILABLE')

    def test_no_identifiers_or_authority(self):
        r=self.call();self.assertNotIn('secret-strategy',str(r));self.assertNotIn('owner_id',str(r));self.assertNotIn('account_id',str(r))
        self.assertFalse(r['training_performed']);self.assertFalse(r['grants_execution_authority']);self.assertEqual(r['decision'],'WAIT')

    def test_sparse_subgroup_suppressed(self):
        rows=fixture();rows[0]=replace(rows[0],observation=replace(rows[0].observation,leverage=1))
        r=self.call(rows);self.assertEqual(r['state'],'DESCRIPTIVE_ONLY')
        self.assertTrue(all(x['mean_realized_r'] is None for x in r['segments'] if x['segment'].startswith('LEVERAGE:')))


if __name__=='__main__': unittest.main()
