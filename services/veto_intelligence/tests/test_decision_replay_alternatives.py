from dataclasses import replace
from datetime import timedelta
from hashlib import sha256
import json
import unittest
from test_decision_replay_guard import NOW
import test_decision_replay_outcome as fixtures
from veto_intelligence.decision_replay_alternatives import compare, PlanReference


class AlternativesTests(unittest.TestCase):
    def setUp(self):
        self.f = fixtures.ReplayOutcomeTests(); self.f.setUp()
        self.plan = {'version':'reference-alternatives-plan-v1','decision_id':self.f.d.decision_id,
                     'decision_version':1,'manifest_sha256':self.f.d.feature_snapshot_reference,
                     'horizon':'1h','costs_bps':{'LONG':20,'SHORT':30}}

    def run_case(self, *, plan=None, raw=None, ref=None, at=None, outcome=None):
        if raw is None: raw=json.dumps(self.plan if plan is None else plan).encode()
        if ref is None: ref=PlanReference(sha256(raw).hexdigest(),NOW)
        return compare(self.f.d,self.f.raw,raw,ref,review_at=at or self.f.at,
                       read_artifact=self.f.reader,outcome_ref=outcome or self.f.ref)

    def test_three_fixed_controls(self):
        r=self.run_case();self.assertEqual(r['state'],'REFERENCE_COMPARISON_ONLY')
        self.assertEqual([x['control'] for x in r['alternatives']],['LONG','SHORT','WAIT'])
        self.assertEqual([x['conditional_net_bps'] for x in r['alternatives']],[480,-530,0])
        self.assertTrue(all(x['actual_pnl'] is None for x in r['alternatives']))

    def test_missing_cost_not_zero(self):
        self.plan['costs_bps']['LONG']=None
        self.assertIsNone(self.run_case()['alternatives'][0]['conditional_net_bps'])

    def test_invalid_cost(self):
        for value in (True,-1,float('nan'),float('inf'),10001):
            self.plan['costs_bps']['LONG']=value
            self.assertEqual(self.run_case()['state'],'PLAN_UNAVAILABLE')
        self.assertEqual(self.f.reads,[])

    def test_late_plan(self):
        raw=json.dumps(self.plan).encode();ref=PlanReference(sha256(raw).hexdigest(),NOW+timedelta(seconds=1))
        self.assertEqual(self.run_case(raw=raw,ref=ref)['state'],'PLAN_UNAVAILABLE');self.assertEqual(self.f.reads,[])

    def test_tampered_plan(self):
        raw=json.dumps(self.plan).encode();ref=PlanReference(sha256(raw).hexdigest(),NOW)
        self.assertEqual(self.run_case(raw=raw+b' ',ref=ref)['state'],'PLAN_UNAVAILABLE')

    def test_wrong_binding(self):
        for key,value in [('decision_id','other'),('decision_version',True),('manifest_sha256','b'*64),('horizon','4h')]:
            self.assertEqual(self.run_case(plan={**self.plan,key:value})['state'],'PLAN_UNAVAILABLE')
        self.assertEqual(self.f.reads,[])

    def test_no_outcome_before_maturity(self):
        r=self.run_case(at=NOW+timedelta(minutes=30));self.assertIsNone(r['alternatives'])
        self.assertEqual(r['replay']['outcome_state'],'PENDING');self.assertEqual(self.f.reads,[self.f.source])

    def test_unavailable_endpoint(self):
        self.f.objects.pop(self.f.future);r=self.run_case()
        self.assertEqual(r['state'],'OUTCOME_UNAVAILABLE');self.assertIsNone(r['alternatives'])

    def test_no_quality_or_authority(self):
        r=self.run_case();self.assertEqual(r['decision'],'WAIT');self.assertFalse(r['grants_execution_authority'])
        self.assertEqual(r['decision_quality'],'NOT_ASSESSED');self.assertFalse(r['prospective_commitment_verified_here'])
        self.assertEqual(r['alternatives'][1]['execution_feasibility'],'NOT_ASSESSED')


if __name__=='__main__': unittest.main()
