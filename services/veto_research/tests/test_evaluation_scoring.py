import copy
import unittest
from unittest.mock import patch
from veto_research.evaluation_protocol import ARMS, digest
from veto_research.evaluation_scoring import score

T = 1800000000000


class ScoringTests(unittest.TestCase):
    def setUp(self):
        self.cases, self.prompts, self.gold = [], [], []
        for cid in ('c1','c2'):
            payload = {'value': '10', 'id': cid}
            source = {'source_hash':digest(payload),'available_at_ms':T-2,'payload':payload}
            prompt = {'case_id':cid,'domain':'CRYPTO','as_of_ms':T-1,'question':'What is the value?', 'response_schema':{'unit':'USD'}}
            gold = {'case_id':cid,'domain':'CRYPTO','as_of_ms':T-1,'sources':[source],
                    'gold_facts':[{'fact_id':'VALUE','source_hash':source['source_hash'],
                                   'numeric':{'value':'10','unit':'USD','abs_tolerance':'0'}}], 'expected_action':'RESEARCH'}
            self.cases.append({'case_id':cid,'cluster_hash':digest(cid),'prompt_hash':digest(prompt),'source_hash':digest([source]),'as_of_ms':T-1})
            self.prompts.append(prompt);self.gold.append(gold)
        self.policy={'tools':'none'};self.design={'frozen_ms':T,'cases_hash':digest(self.cases),'gold_hash':digest(self.gold),
            'dev_groups':[],'arms':{a:'rev1' for a in ARMS},'policy_hash':digest(self.policy)}
        self.h=digest(self.design)
        self.outputs=[{'model_id':'VETO_NATIVE','case_id':'c1','action':'RESEARCH','claims':[{'fact_id':'VALUE',
            'source_hash':self.gold[0]['sources'][0]['source_hash'],'numeric':{'value':'10','unit':'USD'}}]}]
        self.attempts=[self.receipt(self.outputs[0])]
    def receipt(self,o):
        c=next(c for c in self.cases if c['case_id']==o['case_id'])
        return {'case_id':c['case_id'],'arm':o['model_id'],'revision':'rev1','design_hash':self.h,
                'prompt_hash':c['prompt_hash'],'source_hash':c['source_hash'],'started_ms':T+1,'finished_ms':T+2,
                'status':'OK','output_hash':digest(o)}
    def run_score(self):
        return score(self.design,self.cases,self.attempts,self.prompts,self.gold,self.outputs,self.policy,
                     expected_design_hash=self.h,as_of_ms=T+3)
    def rebind(self):
        self.design['cases_hash']=digest(self.cases);self.design['gold_hash']=digest(self.gold);self.h=digest(self.design)
        self.attempts=[self.receipt(o) for o in self.outputs]
    def test_missing_denominator(self):
        r=self.run_score();a=r['by_arm']['VETO_NATIVE'];m=a['metrics']['metrics']
        self.assertEqual(a['response_coverage'],0.5);self.assertEqual(m['gold_fact_recall'],0.5)
        self.assertEqual(m['numeric_fact_recall'],0.5);self.assertEqual(m['research_action_accuracy'],0.5)
        self.assertIsNone(r['by_arm']['GOOGLE']['metrics']);self.assertFalse(r['independent_holdout_verified'])
    def test_no_responses(self):
        self.outputs=[];self.attempts=[]
        with patch('veto_research.evaluation_scoring.evaluate_finance_benchmark') as mock:
            r=self.run_score();mock.assert_not_called()
        self.assertEqual(r['state'],'NO_SCOREABLE_RESPONSES');self.assertTrue(all(x['metrics'] is None for x in r['by_arm'].values()))
    def test_numeric_wrong(self):
        self.outputs[0]['claims'][0]['numeric']['value']='11';self.attempts=[self.receipt(self.outputs[0])]
        m=self.run_score()['by_arm']['VETO_NATIVE']['metrics']['metrics'];self.assertEqual(m['numeric_fact_recall'],0);self.assertEqual(m['unsupported_claims'],1)
    def test_output_tamper(self):
        self.outputs[0]['action']='WAIT'
        with self.assertRaises(ValueError):self.run_score()
    def test_output_missing(self):
        self.outputs=[]
        with self.assertRaises(ValueError):self.run_score()
    def test_failed_attempt_output(self):
        self.attempts[0].update(status='TIMEOUT',output_hash=None)
        with self.assertRaises(ValueError):self.run_score()
    def test_prompt_tamper(self):
        self.prompts[0]['question']='Other question'
        with self.assertRaises(ValueError):self.run_score()
    def test_gold_tamper(self):
        self.gold[0]['gold_facts'][0]['numeric']['value']='11'
        with self.assertRaises(ValueError):self.run_score()
    def test_source_payload_tamper_even_if_manifest_rebound(self):
        self.gold[0]['sources'][0]['payload']['value']='11';self.cases[0]['source_hash']=digest(self.gold[0]['sources']);self.rebind()
        with self.assertRaises(ValueError):self.run_score()
    def test_future_source_even_if_manifest_rebound(self):
        self.gold[0]['sources'][0]['available_at_ms']=T;self.cases[0]['source_hash']=digest(self.gold[0]['sources']);self.rebind()
        with self.assertRaises(ValueError):self.run_score()
    def test_policy_tamper(self):
        self.policy['tools']='web'
        with self.assertRaises(ValueError):self.run_score()
    def test_duplicate_prompt(self):
        self.prompts[1]=copy.deepcopy(self.prompts[0])
        with self.assertRaises(ValueError):self.run_score()
    def test_failed_no_score(self):
        self.outputs=[];self.attempts[0].update(status='FAILED',output_hash=None)
        r=self.run_score();self.assertEqual(r['by_arm']['VETO_NATIVE']['attempts']['FAILED'],1);self.assertIsNone(r['by_arm']['VETO_NATIVE']['metrics'])

if __name__=='__main__':unittest.main()
