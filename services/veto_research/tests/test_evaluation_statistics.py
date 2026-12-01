import unittest
from copy import deepcopy
import test_evaluation_scoring
from veto_research.evaluation_protocol import digest
from veto_research.evaluation_statistics import compare


class StatisticsTests(unittest.TestCase):
    def setUp(self):
        self.f=test_evaluation_scoring.ScoringTests();self.f.setUp()
        self.f.policy.update(comparisons=[['VETO_NATIVE','GOOGLE']],bootstrap_seed=42)
        self.f.design['policy_hash']=digest(self.f.policy)
        self.f.h=digest(self.f.design)
        self.f.attempts=[self.f.receipt(o) for o in self.f.outputs]
    def run_comparison(self):
        f=self.f
        return compare(f.design,f.cases,f.attempts,f.prompts,f.gold,f.outputs,f.policy,
                       expected_design_hash=f.h,as_of_ms=1800000000003)
    def finish(self, arm, case, status):
        f=self.f
        o=deepcopy(f.outputs[0]);o.update(model_id=arm,case_id=case)
        if case=='c2':o['claims'][0]['source_hash']=f.gold[1]['sources'][0]['source_hash']
        a=f.receipt(o)
        if status=='OK':f.outputs.append(o)
        else:a.update(status=status,output_hash=None)
        f.attempts.append(a)
    def test_missing_hold(self):
        self.assertIsNone(self.run_comparison()['comparisons'][0]['mean_delta'])
    def test_all_fail_unmeasured(self):
        self.finish('VETO_NATIVE','c2','OK');self.finish('GOOGLE','c1','FAILED');self.finish('GOOGLE','c2','FAILED')
        self.assertIsNone(self.run_comparison()['comparisons'][0]['mean_delta'])
    def test_failure_denominator(self):
        self.finish('VETO_NATIVE','c2','OK');self.finish('GOOGLE','c1','OK');self.finish('GOOGLE','c2','TIMEOUT')
        r=self.run_comparison()['comparisons'][0]
        self.assertEqual(r['mean_delta'],.5);self.assertEqual(r['paired_ok_cases'],1);self.assertIsNone(r['cluster_interval'])
    def test_no_authority(self):
        r=self.run_comparison();self.assertFalse(r['production_release_authorized']);self.assertFalse(r['cluster_independence_verified'])
    def test_policy_mutation(self):
        self.f.policy['bootstrap_seed']=43
        with self.assertRaises(ValueError):self.run_comparison()
    def test_duplicate_family(self):
        f=self.f;f.policy['comparisons'].append(['GOOGLE','VETO_NATIVE']);f.design['policy_hash']=digest(f.policy);f.h=digest(f.design);f.attempts=[f.receipt(o) for o in f.outputs]
        with self.assertRaises(ValueError):self.run_comparison()
    def test_cluster_interval(self):
        f=self.f;original=deepcopy(f.gold[0]);prompt=deepcopy(f.prompts[0]);f.cases=[];f.gold=[];f.prompts=[];f.outputs=[]
        for i in range(20):
            cid='case'+str(i);g=deepcopy(original);g['case_id']=cid;p=deepcopy(prompt);p['case_id']=cid
            f.gold.append(g);f.prompts.append(p);f.cases.append(dict(case_id=cid,cluster_hash=digest(cid),prompt_hash=digest(p),source_hash=digest(g['sources']),as_of_ms=g['as_of_ms']))
            for arm in ('VETO_NATIVE','GOOGLE'):
                f.outputs.append(dict(model_id=arm,case_id=cid,action='RESEARCH',claims=[{'fact_id':'VALUE','source_hash':g['sources'][0]['source_hash'],'numeric':{'value':'10' if arm=='VETO_NATIVE' else '11','unit':'USD'}}]))
        f.rebind();r=self.run_comparison()['comparisons'][0];self.assertEqual(r['mean_delta'],1);self.assertEqual(r['cluster_interval'],[1,1]);self.assertEqual(self.run_comparison(),self.run_comparison())

if __name__=='__main__':unittest.main()
