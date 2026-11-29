import copy
import unittest
from sequence_gate import verify_pair, STEP

NOW = 1800000000000
SHA = 'a'*40
SYMBOL = 'BTCUSDT'


def rows():
    return [dict(symbol=SYMBOL, source_commit=SHA, observed_ms=NOW-(2-i)*STEP,
                 available_ms=NOW-(2-i)*STEP+100, evidence_id=str(i+1)*64,
                 artifact_id=str(i+3)*64, raw_sha256=str(i+5)*64) for i in range(2)]


def verify(row,symbol,cutoff):
    return dict(artifact_id=row['artifact_id'],available_ms=row['available_ms'],
                brief={'evidence':{'id':row['evidence_id']}})


class SequenceTests(unittest.TestCase):
    def test_valid(self):
        seen=[]
        result=verify_pair(rows(),SYMBOL,SHA,NOW-100,verify,lambda a,b,t: seen.append(t))
        self.assertEqual(result['second_ms']-result['first_ms'],STEP)
        self.assertEqual(seen,[NOW-2*STEP+100])

    def test_faults(self):
        for fault in ('revision','scope','gap','late','reuse','future','missing'):
            with self.subTest(fault=fault):
                r=copy.deepcopy(rows())
                if fault=='revision': r[0]['source_commit']='b'*40
                if fault=='scope': r[0]['symbol']='ETHUSDT'
                if fault=='gap': r[0]['observed_ms']-=STEP
                if fault=='late': r[0]['available_ms']=r[1]['observed_ms']
                if fault=='reuse': r[1]['raw_sha256']=r[0]['raw_sha256']
                if fault=='future': r[1]['available_ms']=NOW
                if fault=='missing': r.pop()
                with self.assertRaises(ValueError): verify_pair(r,SYMBOL,SHA,NOW-100,verify,lambda *a: None)

    def test_verification_mismatch(self):
        def bad(row,symbol,cutoff):
            return dict(verify(row,symbol,cutoff),artifact_id='f'*64)
        with self.assertRaises(ValueError): verify_pair(rows(),SYMBOL,SHA,NOW-100,bad,lambda *a: None)

    def test_memory_failure_propagates(self):
        def bad(*args): raise ValueError('MEMORY')
        with self.assertRaisesRegex(ValueError,'MEMORY'): verify_pair(rows(),SYMBOL,SHA,NOW-100,verify,bad)
