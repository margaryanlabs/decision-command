import unittest
from veto_research.hypothesis_book import build, evaluate_path, digest, STEP

END=1800000000000//STEP*STEP
SCOPE={"instrument":"BTCUSDT","venue":"binance_us","market_type":"spot","quote":"USDT","timeframe":"1h"}


def fixture():
    e={**SCOPE,"observation_time_ms":END,"ingestion_time_ms":END+100,"quality":"VALIDATED_CLOSED_CONTIGUOUS"}
    return {"kind":"VETO_MARKET_BRIEF","version":"market-brief-v1","mode":"RULE_BASED","context":SCOPE.copy(),
            "evidence":{**e,"id":digest(e)},"decision":"WAIT","timeframe_alignment":"CONFLICT",
            "facts":{"close":100,"range_low_24h":90,"range_high_24h":110,"return_24h_pct":2,"last_complete_4h_return_pct":-1},
            "hypothesis":{"direction":"UP","status":"UNPROVEN","expires_ms":END+24*STEP,
                          "confirmation":{"metric":"closed_price","operator":">","threshold":110},
                          "invalidation":{"metric":"closed_price","operator":"<","threshold":90}}}


def row(i, close=100):
    return {"scope":SCOPE.copy(),"observed_ms":END+i*STEP,"available_ms":END+i*STEP+100,"close":close,"evidence_id":f"{i:064x}"}


class HypothesisBookTests(unittest.TestCase):
    def run_path(self, rows, cutoff=None, published=END+200):
        return evaluate_path(build(fixture()),rows,published_ms=published,as_of_ms=cutoff or END+25*STEP)

    def test_three_competing_scenarios_and_no_probability(self):
        b=build(fixture());self.assertEqual([s['kind'] for s in b['scenarios']],['UP_FIRST','DOWN_FIRST','NO_EXIT'])
        self.assertIn('TIMEFRAME_CONFLICT',b['reason_codes']);self.assertIsNone(b['probability']);self.assertFalse(b['grants_execution_authority'])
    def test_first_exit_wins(self):
        self.assertEqual(self.run_path([row(1,111),row(2,89)])['winner'],'UP_FIRST')
        self.assertEqual(self.run_path([row(1,89),row(2,111)])['winner'],'DOWN_FIRST')
    def test_inclusive_range_requires_all_24(self):
        self.assertEqual(self.run_path([row(i,90 if i%2 else 110) for i in range(1,25)])['winner'],'NO_EXIT')
        self.assertEqual(self.run_path([row(1,110)],END+2*STEP)['state'],'PENDING')
    def test_gap_and_late_publication(self):
        self.assertEqual(self.run_path([row(2,111)])['state'],'INCONCLUSIVE_GAP')
        self.assertEqual(self.run_path([row(1,111)],published=END+STEP)['state'],'INCONCLUSIVE_GAP')
        self.assertEqual(self.run_path([],END+26*STEP)['state'],'INCONCLUSIVE_GAP')
    def test_future_and_cross_scope_rejected(self):
        with self.assertRaises(ValueError):self.run_path([row(1,111)],END+STEP)
        r=row(1);r['scope']['instrument']='ETHUSDT'
        with self.assertRaises(ValueError):self.run_path([r])
    def test_tampered_origin_and_book(self):
        b=fixture();b['evidence']['ingestion_time_ms']+=1
        with self.assertRaises(ValueError):build(b)
        b=build(fixture());b['high']=101
        with self.assertRaises(ValueError):evaluate_path(b,[],published_ms=END+200,as_of_ms=END+300)


if __name__=='__main__':unittest.main()
