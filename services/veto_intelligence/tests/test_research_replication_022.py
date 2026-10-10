from __future__ import annotations

import math
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from veto_intelligence.research_replication_022 import (
  START_EPOCH,END_EPOCH,SECONDS,HOURS_EXPECTED,PROTOCOL,
  Candle,evaluate_venue,evaluate_h022,check_candles,
)
from veto_intelligence.research_replication_022_cli import (
  fetch_coinbase,fetch_okx,capture,
)


def bars(venue:str,*,n=HOURS_EXPECTED,removed=()):
    # Deliberately nonstationary deterministic prices to detect lookahead.
    skipped=set(removed)
    return [Candle(START_EPOCH+i*SECONDS,
      80000*math.exp(0.00004*i+0.003*math.sin(i/7)+0.001*math.cos(i/15)),
      1200+i,venue)
      for i in range(n) if i not in skipped]


class ReplicationCore022Tests(unittest.TestCase):
    def test_fixed_timegrid_is_full_sixty_days(self):
        self.assertEqual(HOURS_EXPECTED,1440)
        self.assertEqual((END_EPOCH-START_EPOCH)//SECONDS,1440)
        self.assertEqual(PROTOCOL,"financial-frontier-independent-holdout-022-v1")

    def test_first_score_requires_thirty_three_contiguous_completed_hourly_bars(self):
        self.assertEqual(evaluate_venue(bars("OKX",n=32),"OKX",now_epoch=END_EPOCH).pairedScored,0)
        self.assertEqual(evaluate_venue(bars("OKX",n=33),"OKX",now_epoch=END_EPOCH).pairedScored,0)
        self.assertEqual(evaluate_venue(bars("OKX",n=34),"OKX",now_epoch=END_EPOCH).pairedScored,1)

    def test_full_sixty_day_two_venue_holdout_is_descriptive_never_validated(self):
        r=evaluate_h022({
          "OKX":bars("OKX"),
          "COINBASE":bars("COINBASE"),
        },now_epoch=END_EPOCH)
        self.assertEqual(r.status,"DESCRIPTIVE_ONLY")
        self.assertFalse(r.validatedAlpha)
        self.assertFalse(r.independentPeerReviewed)
        self.assertFalse(r.realTradingEnabled)
        self.assertEqual(r.researchAuthority,"NOT_VALIDATED")
        self.assertTrue(r.crossHorizonPortabilityOnly)
        for x in r.venues:
            self.assertEqual(x.pairedScored,HOURS_EXPECTED-33)
            self.assertEqual(x.missingCandles,0)
            self.assertIsNotNone(x.descriptiveDeltaBps2)
            self.assertEqual(len(x.sourceRowsSha256),64)

    def test_recent_holdout_cannot_be_scored_as_full_when_future_not_occurred(self):
        current=START_EPOCH+80*SECONDS
        r=evaluate_h022({"OKX":bars("OKX",n=79),
            "COINBASE":bars("COINBASE",n=79)},now_epoch=current)
        self.assertEqual(r.status,"COLLECTING_NOT_COMPLETE")
        self.assertLess(r.venues[0].pairedScored,1000)
        with self.assertRaisesRegex(ValueError,"H022_UNCLOSED_FUTURE_CANDLE"):
            evaluate_venue(bars("OKX",n=85),"OKX",now_epoch=current)

    def test_no_data_before_holdout_returns_awaiting_not_zero_profit(self):
        r=evaluate_h022({"OKX":[],"COINBASE":[]},now_epoch=START_EPOCH-1)
        self.assertEqual(r.status,"AWAITING_HOLDOUT")
        self.assertIsNone(r.venues[0].descriptiveDeltaBps2)

    def test_missing_bar_invalidates_pending_forecast_and_restarts_warmup(self):
        v=evaluate_venue(bars("OKX",removed={400}),"OKX",now_epoch=END_EPOCH)
        self.assertEqual(v.gapInterruptions,1)
        self.assertEqual(v.censoredPendingForecasts,1)
        self.assertEqual(v.missingCandles,1)
        self.assertEqual(v.pairedScored,(400-33)+(1039-33))
        self.assertEqual(v.status,"DESCRIPTIVE_ONLY")

    def test_missing_large_gap_cannot_be_interpolated_into_success(self):
        incomplete=evaluate_venue(
            bars("COINBASE",removed=set(range(100,250))),
            "COINBASE",now_epoch=END_EPOCH)
        self.assertEqual(incomplete.missingCandles,150)
        self.assertGreater(incomplete.missingFraction,.05)
        self.assertEqual(incomplete.status,"INSUFFICIENT_EVIDENCE")

    def test_future_or_duplicate_or_invalid_price_is_hard_error(self):
        xs=bars("OKX",n=3)
        for broken in [
          xs+[xs[-1]],
          list(reversed(xs)),
          xs+[Candle(END_EPOCH,90000,1,"OKX")],
          xs+[Candle(START_EPOCH+121,90000,1,"OKX")],
          xs+[Candle(START_EPOCH+3*SECONDS,float("nan"),1,"OKX")],
          xs+[Candle(START_EPOCH+3*SECONDS,0,1,"OKX")],
          xs+[Candle(START_EPOCH+3*SECONDS,10,-1,"OKX")],
          xs+[Candle(START_EPOCH+3*SECONDS,10,1,"COINBASE")],
        ]:
            with self.assertRaises(ValueError):
                check_candles(broken,"OKX")

    def test_cannot_choose_convenient_subset_of_external_venues(self):
        with self.assertRaisesRegex(ValueError,"H022_BOTH_FIXED_VENUES_REQUIRED"):
            evaluate_h022({"OKX":bars("OKX")},now_epoch=END_EPOCH)

    def test_future_shock_must_not_change_earlier_assessment(self):
        xs=bars("COINBASE",n=150)
        a=evaluate_venue(xs[:100],"COINBASE",now_epoch=START_EPOCH+150*SECONDS)
        xs[120]=Candle(xs[120].open_ts,xs[120].close*500,xs[120].volume,"COINBASE")
        b=evaluate_venue(xs[:100],"COINBASE",now_epoch=START_EPOCH+150*SECONDS)
        self.assertEqual(a,b)


class SourceCapture022Tests(unittest.TestCase):
    def test_okx_confirms_completed_bars_and_rejects_unclosed(self):
        stamp=START_EPOCH*1000
        def fake_request(url):
            return {"code":"0","data":[
                [str(stamp+SECONDS*1000),"1","1","1","3","1","1","1","0"],
                [str(stamp),"1","1","1","2","1","1","5","1"],
            ]},"deadbeef"
        with patch("veto_intelligence.research_replication_022_cli._request",side_effect=fake_request):
            rows,manifest=fetch_okx(START_EPOCH+2*SECONDS)
        self.assertEqual(len(rows),1)
        self.assertEqual(rows[0].close,2)
        self.assertEqual(len(manifest),1)

    def test_coinbase_uses_strict_hourly_source_range(self):
        def fake_request(url):
            return {"candles":[
                {"start":str(START_EPOCH),"close":"5","volume":"10"},
                {"start":str(START_EPOCH+SECONDS),"close":"6","volume":"12"},
            ]},"feedface"
        with patch("veto_intelligence.research_replication_022_cli._request",side_effect=fake_request):
            rows,manifest=fetch_coinbase(START_EPOCH+2*SECONDS)
        self.assertEqual(len(rows),2)
        self.assertEqual(rows[1].open_ts,START_EPOCH+SECONDS)

    def test_capture_never_network_calls_before_frozen_start(self):
        with tempfile.TemporaryDirectory() as d:
            with patch("veto_intelligence.research_replication_022_cli._request") as net:
                with self.assertRaisesRegex(RuntimeError,"H022_FUTURE_HOLDOUT"):
                    capture(Path(d),now_epoch=START_EPOCH)
                net.assert_not_called()

    def test_capture_never_overwrites_existing_evidence_folder(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)
            (p/"keep.txt").write_text("immutable")
            with self.assertRaisesRegex(RuntimeError,"H022_IMMUTABLE_SNAPSHOT"):
                capture(p,now_epoch=START_EPOCH+3600)
            self.assertEqual((p/"keep.txt").read_text(),"immutable")


if __name__=="__main__":
    unittest.main()
