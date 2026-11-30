import copy
import unittest
from sequence_gate import verify_pair, verify_chain, STEP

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


class ChainTests(unittest.TestCase):
    def fixture(self):
        start=NOW-4*STEP
        revisions={start+i*STEP: ('a' if i<2 else 'b')*40 for i in range(4)}
        entries=[dict(symbol=SYMBOL, source_commit=revision, observed_ms=hour,
                      available_ms=hour+100, evidence_id=format(i+1,'x')*64,
                      artifact_id=format(i+5,'x')*64,raw_sha256=format(i+9,'x')*64)
                 for i,(hour,revision) in enumerate(revisions.items())]
        return entries,revisions

    def run_chain(self,entries,revisions,read=verify,compare=lambda *a:None,bootstrap=lambda b:None):
        return verify_chain(entries,SYMBOL,revisions,NOW-100,read,compare,bootstrap)

    def test_cross_revision_replay_once(self):
        entries,revisions=self.fixture()
        reads,comparisons,roots=[],[],[]
        def read(row,symbol,cutoff):
            reads.append(row['evidence_id'])
            return verify(row,symbol,cutoff)
        actual=self.run_chain(entries,revisions,read,lambda a,b,t:comparisons.append(t),roots.append)
        self.assertEqual(len(actual),4)
        self.assertEqual(reads,[r['evidence_id'] for r in entries])
        self.assertEqual(comparisons,[r['available_ms'] for r in entries[:-1]])
        self.assertEqual(len(roots),1)

    def test_chain_faults(self):
        for fault in ('missing','revision','scope','late','reuse_nonadjacent','order','future','gap'):
            with self.subTest(fault=fault):
                entries,revisions=self.fixture()
                if fault=='missing': entries.pop()
                if fault=='revision': entries[2]['source_commit']='c'*40
                if fault=='scope': entries[1]['symbol']='SOLUSDT'
                if fault=='late': entries[0]['available_ms']=entries[1]['observed_ms']
                if fault=='reuse_nonadjacent': entries[3]['raw_sha256']=entries[0]['raw_sha256']
                if fault=='order': entries[1],entries[2]=entries[2],entries[1]
                if fault=='future': entries[-1]['available_ms']=NOW
                if fault=='gap': revisions.pop(entries[1]['observed_ms'])
                with self.assertRaises(ValueError): self.run_chain(entries,revisions)

    def test_bootstrap_and_middle_comparison_fail_closed(self):
        entries,revisions=self.fixture()
        def fail(*args): raise ValueError('FORGED')
        with self.assertRaisesRegex(ValueError,'FORGED'):
            self.run_chain(entries,revisions,bootstrap=fail)
        with self.assertRaisesRegex(ValueError,'FORGED'):
            self.run_chain(entries,revisions,compare=fail)
