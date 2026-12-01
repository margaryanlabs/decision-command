import copy
from datetime import datetime, timezone
import unittest
from veto_research.hypothesis_book import digest
from veto_research.learning_manifest import VERSION as MANIFEST_VERSION
from veto_research.learning_review import VERSION, review

H = 3600000
START = 1800000000000
NOW = START+500*H


def fixture():
    rows, predictions = [], []
    for split, start, count in [('TRAIN',0,60),('DEV',100,2),('HOLDOUT',200,40)]:
        for i in range(count):
            t=START+(start+i)*H; sid=digest([split,i]); y=i%2
            rows.append(dict(sample_id=sid,cluster_id=digest(['cluster',sid]),split=split,
                             observed_ms=t,feature_available_ms=t+100,label_observed_ms=t+H,
                             label_available_ms=t+H+100,source_hashes=[digest(['source',sid])],
                             label_hash=digest({'sample_id':sid,'outcome':y})))
            if split=='HOLDOUT':
                predictions.append(dict(sample_id=sid,outcome=y,candidate_probability=.8 if y else .2,
                                        baseline_probability=.5,predicted_ms=t+200))
    manifest=dict(version=MANIFEST_VERSION,scope='PUBLIC_RESEARCH_ONLY',embargo_ms=H,rows=rows)
    metrics=dict(train_count=60,holdout_count=40,brier=.04,baseline_brier=.25,
                 train_stop_ms=START+59*H,holdout_start_ms=START+200*H,holdout_stop_ms=START+239*H)
    passport=dict(version=1,artifact_hash='a'*64,dataset_id='b'*64,source_commit='c'*40,
                  learning_manifest_hash=digest(manifest),summary=dict(model_state='CANDIDATE',evaluation=metrics),
                  scope=dict(venue='BINANCE',symbol='BTCUSDT',market='spot',interval='1h'))
    passport['passport_hash']=digest(passport)
    row=dict(id=passport['passport_hash'],artifact='a'*64,trained_until_ms=metrics['train_stop_ms'],
             evaluation=metrics,created_at=datetime.fromtimestamp((START+250*H)/1000,timezone.utc),
             review_state=None,review_evidence_hash=None,evidence=passport)
    receipt=dict(version=VERSION,candidate_id=row['id'],artifact_hash=row['artifact'],baseline_artifact_hash='d'*64,
                 manifest_hash=digest(manifest),trainer_id='e'*64,reviewer_id='f'*64,frozen_ms=START+150*H,
                 reviewed_ms=START+260*H,verdict='REVIEW_REQUESTED',predictions=predictions)
    return row,manifest,receipt


class ReviewTests(unittest.TestCase):
    def setUp(self): self.row,self.manifest,self.receipt=fixture()
    def run_case(self,sha=None,cutoff=NOW):
        return review(self.row,self.manifest,digest(self.manifest),self.receipt,
                      digest(self.receipt) if sha is None else sha,cutoff)
    def rebind_passport(self):
        e=self.row['evidence'];e['passport_hash']=digest({k:v for k,v in e.items() if k!='passport_hash'})
        self.row['id']=e['passport_hash'];self.receipt['candidate_id']=self.row['id']
    def test_packet_and_scores(self):
        r=self.run_case();self.assertEqual(r['state'],'REVIEW_PACKET_CHECKED')
        self.assertAlmostEqual(r['brier'],.04);self.assertEqual(r['baseline_brier'],.25);self.assertEqual(r['holdout_count'],40)
    def test_revocation_and_rejection(self):
        for state in ('revoked','shadow_rejected'):
            self.row['review_state']=state;self.assertEqual(self.run_case()['state'],'STOP_AND_ARCHIVE')
    def test_legacy_passport(self):
        self.row['evidence'].pop('learning_manifest_hash');self.rebind_passport()
        self.assertEqual(self.run_case()['reason_codes'],['PASSPORT_MANIFEST_LINK_MISSING'])
    def test_manifest_overlap(self):
        self.manifest['rows'][-1]['cluster_id']=self.manifest['rows'][0]['cluster_id']
        self.assertEqual(self.run_case()['reason_codes'],['MANIFEST_NOT_CLEARED'])
    def test_receipt_hash_and_candidate(self):
        self.assertEqual(self.run_case(sha='1'*64)['reason_codes'],['RECEIPT_HASH_MISMATCH'])
        self.receipt['candidate_id']='2'*64;self.assertEqual(self.run_case()['reason_codes'],['RECEIPT_BINDING_INVALID'])
    def test_reviewer_separation(self):
        self.receipt['reviewer_id']=self.receipt['trainer_id'];self.assertEqual(self.run_case()['reason_codes'],['RECEIPT_BINDING_INVALID'])
    def test_freeze_and_future_review(self):
        self.receipt['frozen_ms']=START+201*H;self.assertEqual(self.run_case()['reason_codes'],['SPLIT_OR_FREEZE_MISMATCH'])
        self.row,self.manifest,self.receipt=fixture();self.receipt['reviewed_ms']=NOW+1
        self.assertEqual(self.run_case()['reason_codes'],['RECEIPT_BINDING_INVALID'])
    def test_incomplete_and_duplicate_predictions(self):
        p=self.receipt['predictions'];p.pop();self.assertEqual(self.run_case()['reason_codes'],['INCOMPLETE_PAIRED_HOLDOUT'])
        p.append(copy.deepcopy(p[0]));self.assertEqual(self.run_case()['reason_codes'],['INVALID_PAIRED_PREDICTION'])
    def test_label_and_prediction_time(self):
        p=self.receipt['predictions'][0];p['outcome']=1-p['outcome']
        self.assertEqual(self.run_case()['reason_codes'],['LABEL_OR_PREDICTION_CLOCK_MISMATCH'])
        p['outcome']=1-p['outcome'];p['predicted_ms']=START+201*H
        self.assertEqual(self.run_case()['reason_codes'],['LABEL_OR_PREDICTION_CLOCK_MISMATCH'])
    def test_metric_recomputation(self):
        self.receipt['predictions'][0]['candidate_probability']=.9
        self.assertEqual(self.run_case()['reason_codes'],['RECOMPUTED_METRIC_MISMATCH'])
    def test_declared_review_rejected(self):
        self.receipt['verdict']='REJECTED';self.assertEqual(self.run_case()['state'],'STOP_AND_ARCHIVE')
    def test_no_authority_or_mutation(self):
        before=copy.deepcopy((self.row,self.manifest,self.receipt));r=self.run_case();self.assertEqual(r,self.run_case())
        self.assertEqual(before,(self.row,self.manifest,self.receipt))
        for key in ('training_authorized','promotion_authorized','grants_execution_authority','independent_review_verified_here','artifact_bytes_verified_here','prospective_predictions_verified_here'):
            self.assertFalse(r[key])

if __name__=='__main__': unittest.main()
