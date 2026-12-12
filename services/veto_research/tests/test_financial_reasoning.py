import unittest
from veto_research.financial_reasoning import synthesize,STEP

END=1800000000000//STEP*STEP
NOW=END+1000
SCOPE={"instrument":"BTCUSDT","venue":"binance_us","market_type":"spot","quote":"USDT","timeframe":"1h"}


def brief():
    return {"version":"market-brief-v1","mode":"RULE_BASED","decision":"WAIT","context":SCOPE.copy(),
            "evidence":{**SCOPE,"id":"a"*64,"quality":"VALIDATED_CLOSED_CONTIGUOUS","observation_time_ms":END,"ingestion_time_ms":END+100},
            "facts":{"return_1h_pct":1,"last_complete_4h_return_pct":2,"return_24h_pct":3},
            "timeframe_alignment":"ALIGNED","hypothesis":{"direction":"UP","status":"UNPROVEN"}}


class ReasoningTests(unittest.TestCase):
    def test_alignment_not_prediction(self):
        r=synthesize(brief(),NOW)
        self.assertEqual(r['conclusion'],'DIRECTIONAL_OBSERVATION_ONLY');self.assertEqual(r['independent_directional_sources'],1)
        self.assertIsNone(r['probability']);self.assertFalse(r['grants_execution_authority'])
    def test_timeframe_conflict(self):
        b=brief();b['facts']['last_complete_4h_return_pct']=-2;b['timeframe_alignment']='CONFLICT'
        self.assertEqual(synthesize(b,NOW)['contradictions'],['FOUR_HOUR_VS_DAILY'])
    def test_flat_and_hour_conflict(self):
        b=brief();b['facts'].update(return_1h_pct=0,last_complete_4h_return_pct=0,return_24h_pct=0);b['hypothesis']['direction']='FLAT'
        self.assertEqual(synthesize(b,NOW)['conclusion'],'NO_DIRECTION')
        b['facts']['return_1h_pct']=1;self.assertEqual(synthesize(b,NOW)['conclusion'],'DIRECTION_CONFLICT')
    def test_optional_regime_identity(self):
        b=brief();b['market_regime']={'version':'closed-bar-regime-v1','evidence_id':'a'*64,'observed_ms':END,'decision':'WAIT','grants_execution_authority':False,'trend':'TREND_DOWN'}
        self.assertIn('REGIME_VS_DAILY',synthesize(b,NOW)['contradictions'])
        b['market_regime']['evidence_id']='b'*64;self.assertNotIn('regime',synthesize(b,NOW)['facts'])
    def test_micro_context_is_not_direction_vote(self):
        b=brief();row={'scope':{'instrument':'BTCUSDT','venue':'binance','market':'usdm_perpetual','quote':'USDT'},'source':'funding','decision':'WAIT','grants_execution_authority':False,'evidence_id':'b'*64,'captured_ms':NOW-1,'valid_until_ms':NOW+1}
        b['microstructure_context']={'version':'microstructure-context-v1','symbol':'BTCUSDT','decision':'WAIT','grants_execution_authority':False,'used_for_hypothesis':False,'facts':{'funding':row}}
        r=synthesize(b,NOW);self.assertEqual(len(r['context_only']),1);self.assertEqual(r['independent_directional_sources'],1)
        self.assertEqual(synthesize(b,NOW+2)['context_only'],[])
    def test_reject_invalid_base(self):
        for change in ({'decision':'BUY'},{'timeframe_alignment':'CONFLICT'},{'hypothesis':{'direction':'DOWN','status':'UNPROVEN'}}):
            with self.assertRaises(ValueError):synthesize({**brief(),**change},NOW)
        with self.assertRaises(ValueError):synthesize(brief(),END+2*STEP)

    def test_numeric_boundary(self):
        for value in (True, None, '1', float('nan'), float('inf'), -float('inf'), 10**400, -(10**400)):
            with self.subTest(value=type(value)):
                b=brief()
                b['facts']['return_1h_pct']=value
                with self.assertRaises(ValueError): synthesize(b,NOW)
    def test_malformed_optional_context_does_not_suppress_base(self):
        for facts in (None, [], 'invalid', 1):
            with self.subTest(facts=facts):
                b=brief()
                b['microstructure_context']={'version':'microstructure-context-v1','symbol':'BTCUSDT','decision':'WAIT','grants_execution_authority':False,'used_for_hypothesis':False,'facts':facts}
                r=synthesize(b,NOW)
                self.assertEqual(r['context_only'],[])
                self.assertEqual(r['conclusion'],'DIRECTIONAL_OBSERVATION_ONLY')
                self.assertIsNone(r['probability'])
                self.assertFalse(r['grants_execution_authority'])

if __name__=='__main__':unittest.main()
