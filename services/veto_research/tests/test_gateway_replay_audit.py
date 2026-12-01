import copy
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from test_model_gateway import fixture, NOW
from veto_research.gateway_replay_audit import audit, read_manifest
from veto_research.model_gateway import plan

class AuditTests(unittest.TestCase):
    def setUp(self):
        self.row,self.record=fixture()
        self.case={'symbol':'BTCUSDT','cutoff_ms':NOW,'row':self.row}
        self.native=plan(self.row,'BTCUSDT',NOW,None,verify=lambda *args:self.record)
    def run_audit(self,cases,results=None):
        with patch('veto_research.model_gateway.plan',return_value=self.native,side_effect=results) as mock:
            out=audit(cases,None)
            return out,mock.call_count
    def test_empty(self):
        out,n=self.run_audit([]);self.assertEqual(out['state'],'HOLD');self.assertEqual(n,0)
    def test_success_no_release(self):
        out,n=self.run_audit([self.case]);self.assertEqual(n,2);self.assertEqual(out['verified'],1)
        self.assertFalse(out['provenance_verified']);self.assertFalse(out['production_release_authorized'])
    def test_duplicate_denominator(self):
        out,n=self.run_audit([self.case,self.case]);self.assertEqual(n,2)
        self.assertEqual((out['verified'],out['total'],out['state']),(1,2,'HOLD'))
    def test_bad_index_no_read(self):
        c=copy.deepcopy(self.case);c['row']['raw_sha256']='bad'
        out,n=self.run_audit([c]);self.assertEqual(n,0);self.assertEqual(out['state'],'HOLD')
    def test_stale(self):
        c={**self.case,'cutoff_ms':NOW+7200000};out,n=self.run_audit([c]);self.assertEqual(n,0)
        self.assertEqual(out['verified'],0)
    def test_unavailable(self):
        out,n=self.run_audit([self.case],[{'state':'UNAVAILABLE'}]*2)
        self.assertEqual(out['cases'][0]['state'],'REPLAY_UNAVAILABLE')
    def test_nondeterministic(self):
        changed=copy.deepcopy(self.native);changed['native']['reason_codes'].append('CHANGED')
        out,n=self.run_audit([self.case],[self.native,changed]);self.assertEqual(out['cases'][0]['state'],'INVARIANT_FAILED')
    def test_authority(self):
        changed={**self.native,'provider_execution_authorized':True}
        out,n=self.run_audit([self.case],[changed,changed]);self.assertEqual(out['verified'],0)
    def test_manifest_bounds(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/'manifest.json';p.write_text('[{"x":1,"x":2}]')
            with self.assertRaises(ValueError): read_manifest(p)
            p.write_bytes(b' '*1048577)
            with self.assertRaises(ValueError): read_manifest(p)

if __name__=='__main__': unittest.main()
