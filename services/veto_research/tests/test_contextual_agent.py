import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import Mock
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from veto_research import contextual_agent as a,market_brief as mb
from veto_research.market import canonical,digest
from veto_research.objects import FilesystemObjects
from test_market_brief import fixture,BASE,STEP

NOW=BASE+80*STEP+1000
SCOPE={"symbol":"SOLUSDT","locale":"en","interval":"1h","mode":"research"}

class AgentTests(unittest.TestCase):
    def test_local_route(self):
        self.assertEqual(a.local_plan("макро и память"),["macro","memory"])
        self.assertEqual(a.local_plan("unknown"),["market","challenge"])

    def test_private_and_sensitive_not_sent(self):
        planner=Mock(return_value=["market"])
        for q in ("my Sentinel watch","api_key=secret"):
            out=a.answer(q,SCOPE,lambda name:{"state":"UNAVAILABLE"},planner=planner)
            self.assertEqual(out["llm_calls_attempted"],0)
            self.assertFalse(out["grants_execution_authority"])
        planner.assert_not_called()

    def test_unavailable_and_fallback(self):
        out=a.answer("market",SCOPE,lambda name:{"state":"UNAVAILABLE"},
            planner=Mock(side_effect=ValueError))
        self.assertEqual(out["mode"],"RULE_BASED_FALLBACK")
        self.assertIn("verified evidence unavailable",out["answer"])
        self.assertEqual(out["decision"],"WAIT")

    def test_planner_rejects_unknown_or_mutating_tool(self):
        for sections in (["submit_order"],["market","market"],["sentinel"],[],["unknown"]):
            response=Mock()
            response.json.return_value={"output":[{"type":"message","content":[
                {"type":"output_text","text":json.dumps({"sections":sections})}]}]}
            client=Mock()
            client.post.return_value=response
            with self.assertRaises(ValueError):
                a.external_plan(client,"fake","market",SCOPE)

    def test_direct_planner_cannot_select_private_or_unknown_tool(self):
        for plan in (["sentinel"],["submit_order"],["market","market"],None):
            read=Mock(return_value={"state":"UNAVAILABLE"})
            out=a.answer("market",SCOPE,read,planner=Mock(return_value=plan))
            self.assertEqual(out["mode"],"RULE_BASED_FALLBACK")
            read.assert_called_once_with("market")

    def test_malformed_sections_are_isolated(self):
        for invalid in (None,{"state":"OBSERVED","facts":{}},
                        {"state":"OBSERVED","context":mb.scope("BTCUSDT"),"evidence_id":"a"*64},
                        {"state":"OBSERVED","context":mb.scope("SOLUSDT"),"evidence_id":"fake"}):
            out=a.answer("market challenge",SCOPE,
                         lambda name:invalid if name=="market" else {"state":"NO_VERIFIED_OBSERVATION"})
            self.assertEqual(out["evidence"][0]["payload"],{"state":"UNAVAILABLE"})
            self.assertEqual(out["evidence"][1]["payload"],{"state":"NO_VERIFIED_OBSERVATION"})
            self.assertEqual(out["decision"],"WAIT")

    def test_nonfinite_result_and_oversize_are_rejected(self):
        data={"state":"OBSERVED","context":mb.scope("SOLUSDT"),"evidence_id":"a"*64,
              "observed_ms":NOW,"facts":{"close":float("nan"),"return_1h_pct":0,"return_24h_pct":0}}
        for payload in (data,{**data,"facts":{"close":180,"return_1h_pct":0,"return_24h_pct":0},"extra":"x"*(a.MAX_TOOL_BYTES+1)}):
            out=a.answer("market",SCOPE,lambda _:payload)
            self.assertEqual(out["evidence"][0]["payload"],{"state":"UNAVAILABLE"})

    def test_verified_roundtrip_and_tamper(self):
        raw=json.dumps(fixture()).encode()
        b=mb.analyze("SOLUSDT",raw,BASE+80*STEP,NOW-100)
        with TemporaryDirectory() as directory:
            store=FilesystemObjects(directory)
            raw_id=store.put(raw)
            def row(artifact):
                return {"artifact_id":artifact,"raw_sha256":raw_id,
                    "evidence_id":b["evidence"]["id"],"observed_ms":BASE+80*STEP,"available_ms":NOW}
            conn=Mock()
            conn.execute.return_value.fetchone.return_value=row(store.put(canonical(b)))
            observed=a.read_observation(conn,"SOLUSDT",NOW,store)
            data=a.project("market",observed,NOW,store)
            answer=a.render(["market"],[{"tool":"market","payload":data}],False)
            self.assertIn("180 USDT",answer)
            self.assertIn(b["evidence"]["id"],answer)
            b["facts"]["close"]=999
            conn.execute.return_value.fetchone.return_value=row(store.put(canonical(b)))
            with self.assertRaises(ValueError):
                a.read_observation(conn,"SOLUSDT",NOW,store)

    def test_stale_label(self):
        data={"state":"HISTORICAL_STALE","context":{"instrument":"SOLUSDT"},
            "facts":{"close":180,"return_1h_pct":0,"return_24h_pct":0},"observed_ms":NOW,"evidence_id":"a"*64}
        self.assertIn("Historical snapshot, not current market",a.render(["market"],[{"tool":"market","payload":data}],False))

if __name__=="__main__":
    unittest.main()
