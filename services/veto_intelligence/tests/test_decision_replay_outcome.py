from dataclasses import replace
from datetime import timedelta
from hashlib import sha256
import json
import unittest
from test_decision_replay_guard import NOW, bind, fixture
from veto_intelligence.decision_replay_outcome import OutcomeReference, review


class ReplayOutcomeTests(unittest.TestCase):
    def setUp(self):
        self.objects = {}
        self.reads = []
        self.at = NOW + timedelta(hours=2)
        self.source = self.put(NOW-timedelta(hours=1), NOW-timedelta(minutes=59), 100)
        m = fixture()
        m['sources'][0].update(artifact_sha256=self.source, observed_at=(NOW-timedelta(hours=1)).isoformat(),
                               available_at=(NOW-timedelta(minutes=59)).isoformat())
        self.d,self.raw=bind(m)
        self.future=self.put(NOW+timedelta(hours=1), NOW+timedelta(hours=1,seconds=1), 105)
        self.ref=OutcomeReference(self.d.decision_id,1,self.d.feature_snapshot_reference,'1h',self.future,
                                  NOW+timedelta(hours=1,seconds=2))

    def put(self, observed, available, price, **kw):
        row={'version':'replay-close-receipt-v1','instrument_id':'BTCUSDT','venue':'binance_us',
             'market_type':'spot','quote':'USDT','observed_at':observed.isoformat(),
             'available_at':available.isoformat(),'close':price}
        row.update(kw);raw=json.dumps(row).encode();h=sha256(raw).hexdigest();self.objects[h]=raw;return h

    def reader(self, h, *, max_bytes):
        self.reads.append(h);return self.objects[h]

    def review(self, ref=None, **kw):
        return review(kw.get('decision',self.d),kw.get('raw',self.raw),review_at=kw.get('at',self.at),
                      read_artifact=self.reader,outcome_ref=ref)

    def test_original_context_unchanged(self):
        a=self.review();b=self.review(self.ref)
        self.assertEqual(a['predecision'],b['predecision']);self.assertEqual(b['outcome_state'],'ENDPOINT_OBSERVED')
        self.assertEqual(b['outcome']['market_move_bps'],500);self.assertIsNone(b['outcome']['realized_pnl'])
        self.assertEqual(b['outcome']['decision_quality'],'NOT_ASSESSED')

    def test_pending_does_not_read_future(self):
        r=self.review(self.ref,at=NOW+timedelta(minutes=59))
        self.assertEqual(r['outcome_state'],'PENDING');self.assertEqual(self.reads,[self.source])

    def test_late_publication_or_index(self):
        for available,indexed in ((self.at+timedelta(seconds=1),self.at+timedelta(seconds=2)),
                                  (NOW+timedelta(hours=1),self.at+timedelta(seconds=1))):
            h=self.put(NOW+timedelta(hours=1),available,105)
            r=self.review(replace(self.ref,artifact_sha256=h,indexed_at=indexed))
            self.assertEqual(r['outcome_state'],'UNAVAILABLE');self.assertIsNone(r['outcome'])

    def test_exact_horizon_and_wrong_scope(self):
        for h in (self.put(NOW+timedelta(hours=2),self.at,105),
                  self.put(NOW+timedelta(hours=1),NOW+timedelta(hours=1),105,venue='other'),
                  self.put(NOW+timedelta(hours=1),NOW+timedelta(hours=1),105,instrument_id='ETHUSDT')):
            self.assertEqual(self.review(replace(self.ref,artifact_sha256=h))['outcome_state'],'UNAVAILABLE')

    def test_outcome_binding(self):
        for ref in (replace(self.ref,decision_id='other'),replace(self.ref,decision_version=True),
                    replace(self.ref,manifest_sha256='b'*64),replace(self.ref,horizon='4h')):
            self.assertEqual(self.review(ref)['outcome_state'],'UNAVAILABLE')

    def test_corrupt_source(self):
        self.objects[self.source]+=b' '
        r=self.review(self.ref);self.assertEqual(r['state'],'PREDECISION_UNAVAILABLE');self.assertIsNone(r['predecision'])
        self.assertNotIn(self.future,self.reads)

    def test_typed_feature_recomputation(self):
        m=json.loads(self.raw);m['features']['close']['value']=999
        d,raw=bind(m);self.assertEqual(self.review(decision=d,raw=raw)['state'],'PREDECISION_UNAVAILABLE')
        m=json.loads(self.raw);m['features']['arbitrary_future_return']={'value':5,'source_ids':['s1']}
        d,raw=bind(m);self.assertEqual(self.review(decision=d,raw=raw)['state'],'PREDECISION_UNAVAILABLE')

    def test_bad_endpoint_numbers(self):
        for p in (True,float('nan'),0,-1):
            h=self.put(NOW+timedelta(hours=1),NOW+timedelta(hours=1),p)
            self.assertEqual(self.review(replace(self.ref,artifact_sha256=h))['outcome_state'],'UNAVAILABLE')

    def test_missing_object_and_no_authority(self):
        self.objects.pop(self.future);r=self.review(self.ref)
        self.assertEqual(r['outcome_state'],'UNAVAILABLE');self.assertFalse(r['grants_execution_authority'])
        self.assertFalse(r['publication_provenance_verified_here']);self.assertEqual(r['decision'],'WAIT')


if __name__=='__main__': unittest.main()
