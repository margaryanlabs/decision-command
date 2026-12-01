import unittest
from contextlib import contextmanager
from veto_research.internal_evidence_export import report, STEP

START=1800000000000
END=START+STEP


def row(symbol='BTCUSDT', available=START+100):
    return dict(symbol=symbol, observed_ms=START, available_ms=available,
                artifact_id='a'*64,evidence_id='b'*64,raw_sha256='c'*64)


class Tests(unittest.TestCase):
    def setUp(self):
        self.rows=[];self.queries=[];self.closed=False;self.calls=[]
    @contextmanager
    def session(self):
        self.closed=False
        class Connection:
            def execute(inner,sql,args=None):
                self.queries.append((sql,args));return inner
            def fetchall(inner):return self.rows
        try:yield Connection()
        finally:self.closed=True
    def audit(self,manifest,objects):
        self.assertTrue(self.closed);self.calls.append(manifest)
        return {'cases':[{'state':'REPLAY_VERIFIED','private':'never export'} for c in manifest]}
    def run_report(self, start=START,end=END,as_of=END):
        return report(start,end,as_of,session=self.session,objects=None,audit_fn=self.audit)
    def test_empty_denominator(self):
        r=self.run_report();self.assertEqual((r['expected'],r['verified'],r['state']),(3,0,'HOLD'))
        self.assertEqual(self.calls,[])
    def test_read_only_and_missing(self):
        self.rows=[row()];r=self.run_report()
        self.assertEqual(self.queries[0][0],'SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY')
        self.assertEqual(self.queries[1][1][-1],4)
        self.assertEqual((r['verified'],r['expected']),(1,3))
        self.assertEqual(self.calls[0][0]['cutoff_ms'],START+100)
        self.assertNotIn('private',str(r));self.assertNotIn('a'*64,str(r))
    def test_complete_no_release(self):
        self.rows=[row(s) for s in ('BTCUSDT','ETHUSDT','SOLUSDT')];r=self.run_report()
        self.assertEqual(r['state'],'ALL_SLOTS_REPLAYED')
        for k in ('raw_exported','provenance_verified','production_release_authorized','provider_execution_authorized'):
            self.assertFalse(r[k])
        self.assertEqual(r,self.run_report())
    def test_late(self):
        self.rows=[row(available=START+2*STEP)];r=self.run_report(as_of=START+3*STEP)
        self.assertEqual(r['cases'][0]['state'],'INVALID_OR_UNAVAILABLE');self.assertEqual(self.calls,[])
    def test_duplicate(self):
        self.rows=[row(),row()]
        with self.assertRaises(ValueError):self.run_report()
    def test_unknown_scope(self):
        self.rows=[row('OTHER')]
        with self.assertRaises(ValueError):self.run_report()
    def test_extra_fields(self):
        self.rows=[{**row(),'user':'private'}]
        with self.assertRaises(ValueError):self.run_report()
    def test_bounds(self):
        for args in ((START+1,END,END),(START,START+25*STEP,START+25*STEP),(START,END,START)):
            with self.assertRaises(ValueError):self.run_report(*args)
        self.assertEqual(self.queries,[])

if __name__=='__main__':unittest.main()
