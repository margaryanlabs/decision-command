import unittest
from veto_research.candle_projection import project,validate,STEP
from copy import deepcopy

class CandleProjectionTests(unittest.TestCase):
    def fixture(self):
        start=1800000000000
        bars=[(start+i*STEP,start+(i+1)*STEP,100,102,99,101,10) for i in range(70)]
        brief={"evidence":{"id":"a"*64,"observation_time_ms":bars[-1][1]},
               "facts":{"close":101,"range_low_24h":99,"range_high_24h":102}}
        e={"evidence_id":"a"*64,"observed_ms":bars[-1][1],"facts":brief["facts"]}
        return project(bars,brief),e
    def test_bounded(self):
        chart,e=self.fixture()
        self.assertEqual(len(chart["bars"]),64)
        self.assertEqual(validate(chart,e),chart)
    def test_reject_tamper(self):
        chart,e=self.fixture()
        for fault in ("id","gap","future","price","volume","close","range"):
            with self.subTest(fault=fault):
                c=deepcopy(chart)
                if fault=="id": c["evidence_id"]="b"*64
                elif fault=="gap": c["bars"][1][0]+=STEP
                elif fault=="future": c["observed_ms"]+=STEP
                elif fault=="price": c["bars"][0][2]=50
                elif fault=="volume": c["bars"][0][5]=-1
                elif fault=="close": c["bars"][-1][4]=100
                elif fault=="range": c["bars"][-1][2]=105
                with self.assertRaises(ValueError): validate(c,e)
