import math
import unittest
from veto_research.cross_market import metrics,build,STEP

END=1800000000000//STEP*STEP

def closes(sign=1):
    return {END-(48-i)*STEP:100*math.exp(sign*(0.002*i+0.005*math.sin(i))) for i in range(49)}

class CrossMarketTests(unittest.TestCase):
    def test_perfect_positive_and_negative(self):
        for h in (24,48):
            self.assertAlmostEqual(metrics(closes(),closes(),END,h)["correlation"],1)
            self.assertAlmostEqual(metrics(closes(),closes(-1),END,h)["correlation"],-1)
    def test_relative_return_and_sample_count(self):
        r=metrics(closes(),closes(-1),END,24)
        self.assertEqual(r["samples"],24)
        self.assertAlmostEqual(r["relative_return_pp"],r["left_return_pct"]-r["right_return_pct"])
    def test_constant_undefined(self):
        self.assertIsNone(metrics(closes(),{t:100 for t in closes()},END,24)["correlation"])
    def test_missing_and_invalid_close(self):
        for value in (0,float('nan'),True):
            s=closes();s[END]=value
            with self.assertRaises(ValueError):metrics(s,closes(),END,24)
        s=closes();del s[END-STEP]
        with self.assertRaises(KeyError):metrics(s,closes(),END,24)
    def test_partial_and_future_evidence(self):
        def row(id,available):return {"observed_ms":END,"available_ms":available,"evidence_id":id,"closes":closes()}
        s={"BTCUSDT":row('a',END+1),"ETHUSDT":row('b',END+2),"SOLUSDT":row('c',END+100)}
        r=build("BTCUSDT",END,END+10,s)
        self.assertEqual(r['status'],'PARTIAL');self.assertEqual(len(r['pairs']),1)
        self.assertFalse(r['grants_execution_authority']);self.assertFalse(r['causal_attribution'])
    def test_duplicate_and_unsynchronized(self):
        a={"observed_ms":END,"available_ms":END+1,"evidence_id":"a","closes":closes()}
        s={"BTCUSDT":a,"ETHUSDT":a,"SOLUSDT":{**a,"observed_ms":END-STEP,"evidence_id":"c"}}
        self.assertEqual(build('BTCUSDT',END,END+10,s)['status'],'UNAVAILABLE')

if __name__=='__main__':unittest.main()
