import unittest
from datetime import datetime, UTC
from veto_research.reasoning_context import inventory, STEP

END=1800000000000//STEP*STEP
NOW=END+1000
SCOPE={'instrument':'BTCUSDT'}
R={'as_of_ms':NOW,'observed_ms':END,'scope':SCOPE}


def fixture():
    macro={'source':'ecb_fx','quality':'VALIDATED_SOURCE_SCHEMA','evidence_id':'a'*64,'captured_ms':END,'available_at_ms':END,'observation_period':datetime.fromtimestamp(END/1000,UTC).date().isoformat()}
    peer={'left':'BTCUSDT','right':'ETHUSDT','left_evidence_id':'b'*64,'right_evidence_id':'c'*64,'left_available_ms':END+1,'right_available_ms':END+2,'windows':[{'hours':h,'samples':h,'start_ms':END-h*STEP,'end_ms':END,'correlation':.7,'relative_return_pp':2,'left_return_pct':3,'right_return_pct':1,'direction_agreement':.5} for h in (24,48)]}
    return {'evidence':{'ingestion_time_ms':END+100},'global_context':{'version':'global-context-v1','as_of_ms':END+100,'causal_attribution':False,'facts':{'ecb_fx':macro}},'cross_market_context':{'version':'cross-market-v1','anchor':'BTCUSDT','observed_ms':END,'as_of_ms':NOW,'venue':'binance_us','market_type':'spot','quote':'USDT','timeframe':'1h','decision':'WAIT','causal_attribution':False,'used_for_hypothesis':False,'grants_execution_authority':False,'pairs':[peer],'status':'PARTIAL','missing':{'SOLUSDT':'NO_SYNCHRONIZED_EVIDENCE'}}}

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
        b=fixture();pairs=b['cross_market_context']['pairs'];pairs.append(pairs[0]);self.assertEqual(len(inventory(b,R)),1)



class Core04AdmissionTests(unittest.TestCase):
    def fixture(self):
        from copy import deepcopy
        cross=deepcopy(fixture()["cross_market_context"])
        reasoning={**R,"evidence_id":"b"*64}
        return cross,reasoning

    def test_bound_context_and_bilingual_render(self):
        from veto_research.reasoning_context import admit_cross_market,render_cross_market
        cross,r=self.fixture()
        rows=admit_cross_market(cross,r,END+1)
        self.assertEqual(len(rows),1)
        for ru in (False,True):
            text=" ".join(render_cross_market({**r,"supplemental_context":rows},ru))
            self.assertIn("ETHUSDT",text)
            self.assertIn("["+r["evidence_id"]+"]",text)
            self.assertIn("["+"c"*64+"]",text)
            self.assertIn("+0.700",text)
        self.assertEqual(admit_cross_market(cross,r,END+2),[])

    def test_mismatched_anchor_and_future_cutoff(self):
        from veto_research.reasoning_context import admit_cross_market
        for field,value in (("left_evidence_id","d"*64),("left_available_ms",END+2),
                            ("right_available_ms",NOW+1),("right","BTCUSDT")):
            cross,r=self.fixture()
            cross["pairs"][0][field]=value
            self.assertEqual(admit_cross_market(cross,r,END+1),[])
        cross,r=self.fixture()
        cross["as_of_ms"]=NOW-1
        self.assertEqual(admit_cross_market(cross,r,END+1),[])

    def test_bound_context_checks_anchor_return_magnitude(self):
        from veto_research.reasoning_context import admit_cross_market
        cross, reasoning = self.fixture()
        reasoning["facts"] = {"direction_24h": "UP"}
        self.assertEqual(len(admit_cross_market(cross, reasoning, END+1, anchor_return_pct=3)), 1)
        self.assertEqual(admit_cross_market(cross, reasoning, END+1, anchor_return_pct=2), [])

    def test_undefined_correlation_is_not_zero(self):
        from veto_research.reasoning_context import admit_cross_market,render_cross_market
        cross,r=self.fixture()
        cross["pairs"][0]["windows"][0]["correlation"]=None
        rows=admit_cross_market(cross,r,END+1)
        self.assertIn("undefined",render_cross_market({**r,"supplemental_context":rows})[0])

    def test_duplicate_and_bad_render_rejected(self):
        from veto_research.reasoning_context import admit_cross_market,render_cross_market
        cross,r=self.fixture()
        rows=admit_cross_market(cross,r,END+1)
        cross["pairs"].append(cross["pairs"][0])
        self.assertEqual(admit_cross_market(cross,r,END+1),[])
        rows[0]["anchor_evidence_id"]="f"*64
        with self.assertRaises(ValueError):
            render_cross_market({**r,"supplemental_context":rows})
        self.assertIn("unavailable",render_cross_market({**r,"supplemental_context":[]})[0])

    def test_both_windows_and_exact_relative_return(self):
        from veto_research.reasoning_context import admit_cross_market
        for h in (0,1):
            for field,value in (("samples",23),("end_ms",END+STEP),("left_return_pct",4),
                                ("direction_agreement",.123),("correlation",1.1)):
                cross,r=self.fixture()
                cross["pairs"][0]["windows"][h][field]=value
                self.assertEqual(admit_cross_market(cross,r,END+1),[])
        cross,r=self.fixture()
        cross["pairs"][0]["windows"][1]=cross["pairs"][0]["windows"][0]
        self.assertEqual(admit_cross_market(cross,r,END+1),[])

    def test_duplicate_receipt_and_inconsistent_anchor(self):
        from copy import deepcopy
        from veto_research.reasoning_context import admit_cross_market
        cross,r=self.fixture()
        peer=deepcopy(cross["pairs"][0]);peer["right"]="SOLUSDT"
        cross["pairs"].append(peer);cross["status"]="READY";cross["missing"]={}
        self.assertEqual(admit_cross_market(cross,r,END+1),[])
        peer["right_evidence_id"]="d"*64
        self.assertEqual(len(admit_cross_market(cross,r,END+1)),2)
        peer["windows"][1].update(left_return_pct=4,relative_return_pp=3)
        self.assertEqual(admit_cross_market(cross,r,END+1),[])

    def test_missing_status_and_direction_conflict(self):
        from veto_research.reasoning_context import admit_cross_market
        for changes in ({"status":"READY"},{"missing":{}},{"missing":{"SOLUSDT":"OTHER"}}):
            cross,r=self.fixture();cross.update(changes)
            self.assertEqual(admit_cross_market(cross,r,END+1),[])
        cross,r=self.fixture();r["facts"]={"direction_24h":"DOWN"}
        self.assertEqual(admit_cross_market(cross,r,END+1),[])

if __name__=='__main__':unittest.main()
