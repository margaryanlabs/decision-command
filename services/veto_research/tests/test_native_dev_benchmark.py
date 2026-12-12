import unittest
from veto_research.native_dev_benchmark import cases, run
from veto_research.model_gateway import plan


class BenchmarkTests(unittest.TestCase):
    def test_matrix(self):
        rows=list(cases())
        self.assertEqual(len(rows),81)
        self.assertEqual(len({r[0] for r in rows}),81)
        for symbol in ('BTCUSDT','ETHUSDT','SOLUSDT'):
            self.assertEqual(sum(r[1]==symbol for r in rows),27)
    def test_native_run(self):
        r=run()
        self.assertEqual((r['cases'],r['native_calls'],r['passed']),(81,162,81))
        self.assertIsNone(r['competitor_scores']);self.assertFalse(r['independent_holdout_verified'])
    def test_missing_keeps_denominator(self):
        r=run(lambda *a,**k:{'state':'UNAVAILABLE'})
        self.assertEqual((r['cases'],r['passed']),(81,0))
    def test_wrong_direction_detected(self):
        def corrupt(*a,**k):
            r=plan(*a,**k);r['native']['payload']['facts']['direction_1h']='UNKNOWN';return r
        self.assertEqual(run(corrupt)['passed'],0)
    def test_locale_drift_detected(self):
        def drift(*a,**k):
            r=plan(*a,**k)
            if k['locale']=='ru':r['native']['payload']['limitations']=[]
            return r
        self.assertEqual(run(drift)['passed'],0)
    def test_authority_rejected(self):
        def wrong(*a,**k):
            r=plan(*a,**k);r['provider_execution_authorized']=True;return r
        self.assertEqual(run(wrong)['passed'],0)
    def test_repeatability(self):
        self.assertEqual(run(),run())

    def test_attempt_failures_keep_denominator(self):
        def broken(*args, **kwargs):
            if kwargs['locale'] == 'ru':
                raise RuntimeError('private details')
            return plan(*args, **kwargs)
        r=run(broken)
        self.assertEqual((r['cases'],r['native_calls'],r['passed']),(81,162,0))
        self.assertTrue(all(x['attempt_failures']=={'ru':'PLANNER_ERROR'} for x in r['outcomes']))
        self.assertTrue(all(not x['structured_locale_parity'] for x in r['outcomes']))
        self.assertNotIn('private details',str(r))

    def test_invalid_attempt_keeps_denominator(self):
        for malformed in (None, [], {'native':[]}, {'native':{'payload':[]}}):
            r=run(lambda *args,**kwargs:malformed)
            self.assertEqual((r['cases'],r['native_calls'],r['passed']),(81,162,0))
            self.assertTrue(all(x['attempt_failures']=={'en':'INVALID_RESULT','ru':'INVALID_RESULT'}
                                for x in r['outcomes']))

if __name__=='__main__':unittest.main()
