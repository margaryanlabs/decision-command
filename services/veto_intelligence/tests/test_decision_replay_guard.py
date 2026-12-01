import copy
from dataclasses import replace
from datetime import datetime, timedelta, UTC
from hashlib import sha256
import json
import unittest
from veto_intelligence.decision_evidence_passport import DecisionRecordEvidence, build_decision_evidence_passport
from veto_intelligence.decision_replay_guard import review

NOW = datetime(2026, 12, 1, 0, 0, tzinfo=UTC)


def fixture():
    return {"version":"predecision-manifest-v1", "decision_id":"d1", "decision_version":1,
            "instrument_id":"BTCUSDT", "sources":[{"id":"s1", "artifact_sha256":"a"*64,
                "observed_at":(NOW-timedelta(minutes=2)).isoformat(),
                "available_at":(NOW-timedelta(minutes=1)).isoformat()}],
            "features":{"close":{"value":100,"source_ids":["s1"]}}}


def bind(m=None, raw=None):
    if raw is None:
        raw=json.dumps(fixture() if m is None else m).encode()
    d=DecisionRecordEvidence("d1",1,"BTCUSDT","LONG","WAIT",50,"1h",None,"m1","c1","s1",
        sha256(raw).hexdigest(),NOW,NOW+timedelta(hours=1),"PRIVATE")
    return d,raw


def run(m=None):
    d,raw=bind(m)
    return review(d,raw,review_at=NOW+timedelta(days=1))


class ReplayGuardTests(unittest.TestCase):
    def test_frozen_manifest(self):
        d,raw=bind();r=review(d,raw,review_at=NOW)
        self.assertEqual(r['state'],'MANIFEST_CONTRACT_PASSED')
        self.assertEqual(r['predecision']['passport_key'],build_decision_evidence_passport(d).passport_key)
        self.assertEqual(r['predecision']['features']['close']['value'],100)
        self.assertIsNone(r['outcome']);self.assertFalse(r['source_replay_verified_here'])

    def test_later_review_cannot_change_predecision(self):
        d,raw=bind();self.assertEqual(review(d,raw,review_at=NOW),review(d,raw,review_at=NOW+timedelta(days=5)))

    def test_future_availability(self):
        m=fixture();m['sources'][0]['available_at']=(NOW+timedelta(seconds=1)).isoformat()
        self.assertEqual(run(m)['state'],'UNAVAILABLE')

    def test_observation_after_availability(self):
        m=fixture();m['sources'][0]['observed_at']=NOW.isoformat()
        self.assertEqual(run(m)['state'],'UNAVAILABLE')

    def test_timezone_and_review_cutoff(self):
        m=fixture();m['sources'][0]['available_at']='2026-11-30T23:59:00'
        self.assertEqual(run(m)['state'],'UNAVAILABLE')
        d,raw=bind()
        for t in (NOW-timedelta(seconds=1),NOW.replace(tzinfo=None)):
            self.assertEqual(review(d,raw,review_at=t)['state'],'UNAVAILABLE')

    def test_digest_and_record_binding(self):
        d,raw=bind()
        self.assertEqual(review(d,raw+b' ',review_at=NOW)['state'],'UNAVAILABLE')
        for change in ({'decision_id':'d2'},{'decision_version':2},{'instrument_id':'ETHUSDT'}):
            self.assertEqual(review(replace(d,**change),raw,review_at=NOW)['state'],'UNAVAILABLE')

    def test_unbound_and_duplicate_sources(self):
        m=fixture();m['features']['close']['source_ids']=['other'];self.assertEqual(run(m)['state'],'UNAVAILABLE')
        m=fixture();m['sources'].append(copy.deepcopy(m['sources'][0]));self.assertEqual(run(m)['state'],'UNAVAILABLE')

    def test_outcome_field_not_admitted(self):
        m=fixture();m['forward_return_bps']=100
        self.assertEqual(run(m)['state'],'UNAVAILABLE')
        m=fixture();m['features']['close']['future_return']=100
        self.assertEqual(run(m)['state'],'UNAVAILABLE')

    def test_malformed_and_nonfinite(self):
        for v in (True,float('nan'),float('inf'),'100'):
            m=fixture();m['features']['close']['value']=v;self.assertEqual(run(m)['state'],'UNAVAILABLE')
        raw=b'{"version":1,"version":2}';d,raw=bind(raw=raw)
        self.assertEqual(review(d,raw,review_at=NOW)['state'],'UNAVAILABLE')

    def test_legacy_reference_and_size(self):
        d,raw=bind();self.assertEqual(review(replace(d,feature_snapshot_reference='client-snapshot'),raw,review_at=NOW)['state'],'UNAVAILABLE')
        d,raw=bind(raw=b'x'*65537);self.assertEqual(review(d,raw,review_at=NOW)['state'],'UNAVAILABLE')

    def test_no_authority_and_failure_no_payload(self):
        r=run();self.assertEqual(r['decision'],'WAIT');self.assertFalse(r['grants_execution_authority'])
        self.assertFalse(r['publication_provenance_verified_here'])
        m=fixture();m['features']['close']['source_ids']=[];r=run(m)
        self.assertIsNone(r['predecision']);self.assertIsNone(r['outcome'])


if __name__=='__main__':unittest.main()
