import os
import sys
from pathlib import Path
from datetime import UTC,datetime
from contextlib import contextmanager
import unittest
from unittest.mock import Mock,patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from veto_research import observatory as o
NOW=1800000000000

class ObservatoryTests(unittest.TestCase):
    def test_heartbeat_fresh_stale_and_missing(self):
        conn=Mock()
        for age,status in ((1000,"RECENT_HEARTBEAT"),(181000,"STALE_HEARTBEAT"),(-1000,"CLOCK_CONFLICT")):
            conn.execute.return_value.fetchone.return_value={"heartbeat_at":datetime.fromtimestamp((NOW-age)/1000,UTC),"source_commit":"a"*40}
            self.assertEqual(o.worker_state(conn,NOW)["status"],status)
        conn.execute.return_value.fetchone.return_value=None
        self.assertEqual(o.worker_state(conn,NOW)["status"],"NO_HEARTBEAT")

    def test_empty_success_is_zero_but_latency_unknown(self):
        conn=Mock()
        conn.execute.return_value.fetchall.return_value=[]
        out=o.observations(conn,NOW)
        self.assertEqual(len(out["symbols"]),3)
        self.assertEqual(out["symbols"][0]["completed"],0)
        self.assertIsNone(out["symbols"][0]["p95_elapsed_ms"])

    def test_missing_sections_not_zero(self):
        @contextmanager
        def broken(actor):
            raise RuntimeError("fixture")
            yield
        out=o.snapshot("actor",now=NOW,session=broken)
        self.assertTrue(all(x["status"]=="UNAVAILABLE" for x in out["sections"].values()))
        self.assertIsNone(out["infrastructure"]["billing_usd"])
        self.assertFalse(out["grants_execution_authority"])

    def test_no_telemetry_write_when_disabled(self):
        session=Mock()
        with patch.dict(os.environ,{"VETO_AI_OBSERVATORY_ENABLED":"false"}):
            o.capture_heartbeat("a"*40,session)
            self.assertEqual(o.capture_agent("actor",{"llm_calls_attempted":0},session),{"llm_calls_attempted":0})
        session.assert_not_called()

    def test_agent_counts_attempts_not_training(self):
        conn=Mock()
        o.record_agent(conn,"actor",{"llm_calls_attempted":1})
        self.assertEqual(conn.execute.call_args.args[1],("actor",1))
        with self.assertRaises(ValueError):
            o.record_agent(conn,"actor",{"llm_calls_attempted":2})

if __name__=="__main__":
    unittest.main()
