import unittest
from datetime import datetime, UTC
from veto_research.reasoning_context import inventory, STEP

END=1800000000000//STEP*STEP
NOW=END+1000
SCOPE={'instrument':'BTCUSDT'}
R={'as_of_ms':NOW,'observed_ms':END,'scope':SCOPE}


def fixture():
    macro={'source':'ecb_fx','quality':'VALIDATED_SOURCE_SCHEMA','evidence_id':'a'*64,'captured_ms':END,'available_at_ms':END,'observation_period':datetime.fromtimestamp(END/1000,UTC).date().isoformat()}
    peer={'left':'BTCUSDT','right':'ETHUSDT','left_evidence_id':'b'*64,'right_evidence_id':'c'*64,'left_available_ms':END+1,'right_available_ms':END+2,'windows':[{'hours':24,'samples':24,'start_ms':END-24*STEP,'end_ms':END,'correlation':.7,'relative_return_pp':2},{'hours':48}]}
    return {'evidence':{'ingestion_time_ms':END+100},'global_context':{'version':'global-context-v1','as_of_ms':END+100,'causal_attribution':False,'facts':{'ecb_fx':macro}},'cross_market_context':{'version':'cross-market-v1','anchor':'BTCUSDT','observed_ms':END,'as_of_ms':NOW,'venue':'binance_us','market_type':'spot','quote':'USDT','timeframe':'1h','decision':'WAIT','causal_attribution':False,'used_for_hypothesis':False,'grants_execution_authority':False,'pairs':[peer]}}

class InventoryTests(unittest.TestCase):
    def test_both_contexts(self):
        rows=inventory(fixture(),R);self.assertEqual([r['kind'] for r in rows],['MACRO','CROSS_MARKET']);self.assertEqual(rows[1]['correlation_24h'],.7)
    def test_missing(self):
        self.assertEqual(inventory({},R),[])
    def test_macro_stale_or_future(self):
        for t in (END-3*86400000,NOW+1):
            b=fixture();b['global_context']['facts']['ecb_fx'].update(captured_ms=t,available_at_ms=t)
            self.assertEqual([r['kind'] for r in inventory(b,R)],['CROSS_MARKET'])
    def test_cross_scope_or_time(self):
        for changes in ({'anchor':'SOLUSDT'},{'as_of_ms':NOW+1},{'grants_execution_authority':True}):
            b=fixture();b['cross_market_context'].update(changes);self.assertEqual([r['kind'] for r in inventory(b,R)],['MACRO'])
    def test_null_correlation_and_invalid(self):
        b=fixture();w=b['cross_market_context']['pairs'][0]['windows'][0];w['correlation']=None
        self.assertIsNone(inventory(b,R)[1]['correlation_24h']);w['correlation']=2;self.assertEqual(len(inventory(b,R)),1)
    def test_duplicate_peer(self):
        b=fixture();pairs=b['cross_market_context']['pairs'];pairs.append(pairs[0]);self.assertEqual(len(inventory(b,R)),2)

if __name__=='__main__':unittest.main()
