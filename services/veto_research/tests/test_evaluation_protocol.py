import copy
import unittest
from veto_research.evaluation_protocol import ARMS, audit, digest

T=1800000000000

class Tests(unittest.TestCase):
    def setUp(self):
        self.cases=[dict(case_id='case1',cluster_hash='a'*64,prompt_hash='b'*64,source_hash='c'*64,as_of_ms=T-1)]
        self.d=dict(frozen_ms=T,cases_hash=digest(self.cases),gold_hash='d'*64,dev_groups=['e'*64],arms={a:'rev1' for a in ARMS},policy_hash='f'*64)
        self.h=digest(self.d)
        self.attempts=[dict(case_id='case1',arm=a,revision='rev1',design_hash=self.h,prompt_hash='b'*64,source_hash='c'*64,started_ms=T+1,finished_ms=T+2,status='OK',output_hash='1'*64) for a in ARMS]
    def run_audit(self):
        return audit(self.d,self.cases,self.attempts,expected_design_hash=self.h,as_of_ms=T+3)
    def test_complete_no_claim(self):
        r=self.run_audit();self.assertEqual(r['state'],'RECEIPTS_COMPLETE');self.assertIsNone(r['competitor_scores']);self.assertFalse(r['independent_holdout_verified'])
    def test_missing(self):
        self.attempts.pop();r=self.run_audit();self.assertEqual(r['state'],'HOLD');self.assertEqual(r['by_arm']['GOOGLE']['MISSING'],1)
    def test_failures_count(self):
        self.attempts[0].update(status='TIMEOUT',output_hash=None);r=self.run_audit();self.assertEqual(r['by_arm']['VETO_NATIVE']['TIMEOUT'],1)
    def test_design_mutation(self):
        self.d['policy_hash']='2'*64
        with self.assertRaises(ValueError):self.run_audit()
    def test_dev_overlap(self):
        self.cases[0]['cluster_hash']='e'*64;self.d['cases_hash']=digest(self.cases);self.h=digest(self.d);self.attempts=[]
        with self.assertRaises(ValueError):self.run_audit()
    def test_future_case(self):
        self.cases[0]['as_of_ms']=T+1;self.d['cases_hash']=digest(self.cases);self.h=digest(self.d);self.attempts=[]
        with self.assertRaises(ValueError):self.run_audit()
    def test_duplicate(self):
        self.attempts[-1]=copy.deepcopy(self.attempts[0])
        with self.assertRaises(ValueError):self.run_audit()
    def test_mismatched_input(self):
        self.attempts[0]['source_hash']='2'*64
        with self.assertRaises(ValueError):self.run_audit()
    def test_revision(self):
        self.attempts[0]['revision']='rev2'
        with self.assertRaises(ValueError):self.run_audit()
    def test_pre_freeze(self):
        self.attempts[0]['started_ms']=T
        with self.assertRaises(ValueError):self.run_audit()
    def test_failed_output(self):
        self.attempts[0]['status']='FAILED'
        with self.assertRaises(ValueError):self.run_audit()
    def test_no_attempts(self):
        self.attempts=[];self.assertEqual(self.run_audit()['attempts_recorded'],0)
