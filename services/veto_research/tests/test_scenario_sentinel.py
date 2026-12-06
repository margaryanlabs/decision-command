import os
from pathlib import Path
import sys
import unittest
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from veto_research import scenario_sentinel as s
from test_market_brief import brief, fixture, BASE, STEP

HOUR=BASE+80*STEP

def watch(**kw):
    return {"symbol":"BTCUSDT","direction":"UP","confirmation":185.0,"invalidation":175.0,
        "created_ms":HOUR+100,"last_observed_ms":HOUR,"expires_ms":HOUR+3*STEP,
        "state":"WATCHING",**kw}

def observation(hour=1,price=180):
    b=brief(fixture(offset=hour),cutoff=HOUR+hour*STEP)
    b["facts"]["close"]=price
    return b

class SentinelTests(unittest.TestCase):
    def test_rules_and_strict_boundaries(self):
        s.valid_levels("UP",185.,175.,180.)
        s.valid_levels("DOWN",175.,185.,180.)
        for x in (float("nan"),float("inf"),True,180.,-1):
            with self.assertRaises(ValueError):
                s.valid_levels("UP",x,175.,180.)
        self.assertEqual(s.evaluate(watch(),observation(price=185))["state"],"WATCHING")
        self.assertEqual(s.evaluate(watch(),observation(price=186))["state"],"CONFIRMED")
        self.assertEqual(s.evaluate(watch(),observation(price=174))["state"],"INVALIDATED")

    def test_down(self):
        w=watch(direction="DOWN",confirmation=175.,invalidation=185.)
        self.assertEqual(s.evaluate(w,observation(price=174))["state"],"CONFIRMED")
        self.assertEqual(s.evaluate(w,observation(price=186))["state"],"INVALIDATED")

    def test_malformed_active_terms_cannot_trigger_a_transition(self):
        for change in ({"direction":"BUY"},{"confirmation":True},{"confirmation":170},
                       {"expires_ms":HOUR+3*STEP+1},{"last_observed_ms":float(HOUR)}):
            with self.subTest(change=change), self.assertRaises(ValueError):
                s.evaluate(watch(**change),observation(price=190))
        self.assertIsNone(s.evaluate(watch(state="CANCELLED",direction="BUY"),observation()))

    def test_no_replay_or_terminal_rewrite(self):
        self.assertIsNone(s.evaluate(watch(),observation(0)))
        self.assertIsNone(s.evaluate(watch(state="CANCELLED"),observation(price=200)))
        self.assertIsNone(s.evaluate(watch(state="CONFIRMED"),observation(price=170)))

    def test_missing_and_pre_creation_observations(self):
        self.assertEqual(s.evaluate(watch(),observation(2,190))["state"],"DATA_GAP")
        # A watch cannot have been created at or beyond its anchor's next close.
        for created in (HOUR+STEP,HOUR+STEP+1):
            with self.subTest(created=created), self.assertRaisesRegex(ValueError,"invalid active watch chronology"):
                s.evaluate(watch(created_ms=created),observation(price=190))
        # A legitimate watch created immediately before the close is prospective.
        self.assertEqual(s.evaluate(watch(created_ms=HOUR+STEP-1),observation(price=190))["state"],"CONFIRMED")

    def test_expiry_and_evidence_scope(self):
        self.assertEqual(s.evaluate(watch(last_observed_ms=HOUR+2*STEP),observation(3))["state"],"EXPIRED")
        with self.assertRaises(ValueError):
            s.evaluate(watch(symbol="ETHUSDT"),observation())
        b=observation()
        b["evidence"]["quality"]="STALE"
        with self.assertRaises(ValueError):
            s.evaluate(watch(),b)

    def test_overdue_presentation_does_not_invent_terminal_state(self):
        w=watch()
        self.assertEqual(s.presentation(w,HOUR+STEP)["monitoring_status"],"WATCHING")
        out=s.presentation(w,HOUR+STEP+s.STALE_GRACE_MS+1)
        self.assertEqual(out["monitoring_status"],"DATA_OVERDUE")
        self.assertEqual(out["state"],"WATCHING")
        self.assertEqual(s.presentation(watch(state="CONFIRMED"),HOUR+10*STEP)["monitoring_status"],"CONFIRMED")

    def test_disabled_monitoring_and_cancellation_without_quota(self):
        from unittest.mock import Mock
        w=watch()
        self.assertEqual(s.presentation(w,HOUR+STEP,monitoring_enabled=False)["monitoring_status"],"MONITORING_DISABLED")
        self.assertEqual(s.presentation(w,HOUR+STEP,monitoring_enabled=False)["state"],"WATCHING")
        conn=Mock()
        conn.execute.return_value.fetchone.side_effect=[w,{**w,"state":"CANCELLED"}]
        with patch.object(s,"write_quota",side_effect=AssertionError("cancellation must not require quota")):
            self.assertEqual(s.cancel(conn,"actor","watch")["state"],"CANCELLED")
        self.assertEqual(conn.execute.call_count,3)

    def test_list_scoped_by_asset(self):
        from unittest.mock import Mock
        conn=Mock()
        s.list_watches(conn,"actor","SOLUSDT")
        self.assertIn("actor=%s and symbol=%s",conn.execute.call_args.args[0])
        self.assertEqual(conn.execute.call_args.args[1],("actor","SOLUSDT",s.MAX_HISTORY))

    def test_conflicting_anchor_aborts_publication(self):
        from unittest.mock import Mock
        conn=Mock()
        conn.execute.return_value.fetchone.return_value={"evidence_id":"b"*64,"close_price":180}
        with patch.dict(os.environ,{"VETO_AI_SENTINEL_ENABLED":"true"}):
            with self.assertRaisesRegex(ValueError,"conflicting published anchor"):
                s.publish(conn,observation())
        self.assertEqual(conn.execute.call_count,3)

    def test_monitoring_admission_requires_all_flags(self):
        flags={"VETO_AI_SENTINEL_ENABLED":"true","VETO_CONTINUOUS_MARKET_ENABLED":"true",
               "VETO_MARKET_BRIEF_SOURCE_APPROVED":"true"}
        with patch.dict(os.environ,flags):
            self.assertTrue(s.monitoring_configured())
            for name in flags:
                with patch.dict(os.environ,{name:"false"}):
                    self.assertFalse(s.monitoring_configured())

    def test_flag_default_off(self):
        from unittest.mock import Mock
        with patch.dict(os.environ,{"VETO_AI_SENTINEL_ENABLED":"false"}):
            conn=Mock()
            self.assertEqual(s.publish(conn,observation()),0)
            conn.execute.assert_not_called()

if __name__=="__main__":
    unittest.main()
