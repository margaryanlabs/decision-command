import unittest
import test_evaluation_scoring
from veto_research.evaluation_protocol import digest
from veto_research.evaluation_custody import review, mac


class CustodyTests(unittest.TestCase):
    def setUp(self):
        self.f = test_evaluation_scoring.ScoringTests(); self.f.setUp()
        self.f.prompts[1]['question'] = 'What is the second value?'
        self.f.cases[1]['prompt_hash'] = digest(self.f.prompts[1])
        self.f.policy.update(dev_source_hashes=[],dev_prompt_content_hashes=[])
        self.keys = {'CUSTODIAN':b'a'*32,'REVIEWER':b'b'*32}
        self.freeze()

    def freeze(self):
        f=self.f
        f.design['policy_hash']=digest(f.policy); f.rebind()
        self.receipts={}
        for role,key in self.keys.items():
            s=dict(role=role,actor=role.lower(),design_hash=f.h,signed_ms=f.design['frozen_ms'],
                   rights_reviewed=True,labels_reviewed=True,clusters_reviewed=True)
            self.receipts[role]={'statement':s,'mac':mac(key,s)}

    def run_review(self):
        f=self.f
        return review(f.design,f.cases,f.prompts,f.gold,f.policy,self.receipts,
                      expected_design_hash=f.h,as_of_ms=1800000000003,
                      custodian_key=self.keys['CUSTODIAN'],reviewer_key=self.keys['REVIEWER'])

    def test_valid_no_independence_claim(self):
        r=self.run_review();self.assertTrue(r['receipt_macs_verified']);self.assertFalse(r['independent_holdout_verified'])
        self.assertFalse(r['production_release_authorized']);self.assertEqual(r['cases'],2)
    def test_same_key(self):
        self.keys['REVIEWER']=self.keys['CUSTODIAN'];self.freeze()
        with self.assertRaises(ValueError):self.run_review()
    def test_same_actor(self):
        s=self.receipts['REVIEWER']['statement'];s['actor']='custodian';self.receipts['REVIEWER']['mac']=mac(self.keys['REVIEWER'],s)
        with self.assertRaises(ValueError):self.run_review()
    def test_modified_receipt(self):
        self.receipts['REVIEWER']['statement']['actor']='other'
        with self.assertRaises(ValueError):self.run_review()
    def test_late_receipt(self):
        s=self.receipts['REVIEWER']['statement'];s['signed_ms']+=1;self.receipts['REVIEWER']['mac']=mac(self.keys['REVIEWER'],s)
        with self.assertRaises(ValueError):self.run_review()
    def test_rights_missing(self):
        s=self.receipts['REVIEWER']['statement'];s['rights_reviewed']=False;self.receipts['REVIEWER']['mac']=mac(self.keys['REVIEWER'],s)
        with self.assertRaises(ValueError):self.run_review()
    def test_dev_source_overlap(self):
        self.f.policy['dev_source_hashes']=[self.f.gold[0]['sources'][0]['source_hash']];self.freeze()
        with self.assertRaises(ValueError):self.run_review()
    def test_dev_prompt_overlap(self):
        p=self.f.prompts[0];self.f.policy['dev_prompt_content_hashes']=[digest({'question':p['question'],'response_schema':p['response_schema']})];self.freeze()
        with self.assertRaises(ValueError):self.run_review()
    def test_shared_source_across_clusters(self):
        f=self.f;f.gold[1]['sources']=f.gold[0]['sources'];f.gold[1]['gold_facts']=f.gold[0]['gold_facts'];f.cases[1]['source_hash']=digest(f.gold[1]['sources']);self.freeze()
        with self.assertRaises(ValueError):self.run_review()
    def test_shared_prompt_across_clusters(self):
        f=self.f;f.prompts[1]['question']=f.prompts[0]['question'];f.cases[1]['prompt_hash']=digest(f.prompts[1]);self.freeze()
        with self.assertRaises(ValueError):self.run_review()
    def test_shared_prompt_same_cluster(self):
        f=self.f;f.prompts[1]['question']=f.prompts[0]['question'];f.cases[1]['prompt_hash']=digest(f.prompts[1]);f.cases[1]['cluster_hash']=f.cases[0]['cluster_hash'];self.freeze()
        self.assertEqual(self.run_review()['declared_clusters'],1)

if __name__=='__main__':unittest.main()
