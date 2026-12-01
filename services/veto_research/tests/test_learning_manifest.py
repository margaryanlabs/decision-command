import copy
import unittest
from veto_research.hypothesis_book import digest
from veto_research.learning_manifest import review, VERSION, SPLITS

H=3600000
START=1800000000000
NOW=START+100*H


def fixture():
    rows=[]
    for i,s in enumerate(SPLITS):
        t=START+i*10*H
        rows.append(dict(sample_id=digest(['sample',i]),cluster_id=digest(['cluster',i]),split=s,
                         observed_ms=t,feature_available_ms=t+100,label_observed_ms=t+H,
                         label_available_ms=t+H+100,source_hashes=[digest(['source',i])],label_hash=digest(['label',i])))
    return dict(version=VERSION,scope='PUBLIC_RESEARCH_ONLY',embargo_ms=H,rows=rows)


class ManifestTests(unittest.TestCase):
    def setUp(self): self.m=fixture()
    def run_case(self,sha=None,cutoff=NOW):
        return review(self.m,digest(self.m) if sha is None else sha,cutoff)
    def test_clean_contract_not_training_permission(self):
        r=self.run_case();self.assertEqual(r['state'],'MANIFEST_CONTRACT_CHECKED')
        self.assertEqual(r['split_counts'],dict.fromkeys(SPLITS,1));self.assertFalse(r['training_authorized'])
        self.assertFalse(r['promotion_authorized']);self.assertFalse(r['independent_holdout_verified'])
    def test_source_overlap(self):
        self.m['rows'][2]['source_hashes']=self.m['rows'][0]['source_hashes'][:]
        self.assertIn('SOURCE_OR_LABEL_OVERLAP',self.run_case()['reason_codes'])
    def test_label_to_feature_overlap(self):
        self.m['rows'][2]['source_hashes']=[self.m['rows'][1]['label_hash']]
        self.assertEqual(self.run_case()['state'],'QUARANTINED')
    def test_cluster_overlap(self):
        self.m['rows'][2]['cluster_id']=self.m['rows'][0]['cluster_id']
        self.assertIn('CLUSTER_OVERLAP',self.run_case()['reason_codes'])
    def test_late_label_embargo(self):
        self.m['rows'][0]['label_available_ms']=self.m['rows'][1]['observed_ms']-100
        self.assertIn('TEMPORAL_EMBARGO_VIOLATION',self.run_case()['reason_codes'])
    def test_feature_after_label(self):
        self.m['rows'][0]['feature_available_ms']=self.m['rows'][0]['label_observed_ms']
        self.assertEqual(self.run_case()['reason_codes'],['INVALID_SAMPLE_CHRONOLOGY'])
    def test_future_label(self):
        self.assertEqual(self.run_case(cutoff=START+20*H)['state'],'QUARANTINED')
    def test_missing_split(self):
        self.m['rows'].pop();self.assertIn('MISSING_SPLIT',self.run_case()['reason_codes'])
    def test_duplicate_samples(self):
        self.m['rows'][2]['sample_id']=self.m['rows'][0]['sample_id']
        self.assertEqual(self.run_case()['state'],'UNAVAILABLE')
    def test_tamper(self):
        sha=digest(self.m);self.m['embargo_ms']=2*H
        self.assertEqual(self.run_case(sha)['state'],'UNAVAILABLE')
    def test_scope_and_bounds(self):
        self.m['scope']='PRIVATE';self.assertEqual(self.run_case()['state'],'UNAVAILABLE')
        self.m=fixture();self.m['embargo_ms']=True;self.assertEqual(self.run_case()['state'],'UNAVAILABLE')
    def test_determinism_and_no_mutation(self):
        before=copy.deepcopy(self.m);a=self.run_case();self.assertEqual(a,self.run_case());self.assertEqual(self.m,before)
        self.assertFalse(a['privacy_verified_here']);self.assertFalse(a['sample_sufficiency_verified_here'])

if __name__=='__main__': unittest.main()
