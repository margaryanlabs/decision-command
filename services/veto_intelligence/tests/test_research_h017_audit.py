from __future__ import annotations

import unittest
from datetime import datetime,timedelta,timezone
from veto_intelligence.research_h017_core import (
  PROTOCOL,make_h017_forecast,score_h017_forecast,
)
from veto_intelligence.research_h017_audit_core import audit_h017

T0=datetime(2026,10,10,15,0,tzinfo=timezone.utc)
START=T0-timedelta(seconds=1)


def fixture(n=38):
    marks=[
      {"market_ts":T0+timedelta(seconds=60*i),
       "reference_price":80000*(1+0.00007*i+0.0005*(i%7))}
      for i in range(n)
    ]
    frozen=[]
    outcomes=[]
    by_index={}
    for i in range(n):
        f=make_h017_forecast(
           [(r["market_ts"],r["reference_price"]) for r in marks[:i+1]],
           preregistered_at=START)
        if f is None:
            continue
        frozen.append({
          "forecast_ts":f.timestamp,"reference_price":f.reference_price,
          "baseline_abs_bps":f.baseline_abs_return_bps,
          "challenger_abs_bps":f.challenger_abs_return_bps,"protocol":PROTOCOL,
        })
        by_index[i]=f
    for i,f in by_index.items():
        if i+1>=n:
            continue
        o=score_h017_forecast(f,observed_ts=marks[i+1]["market_ts"],
                                observed_price=marks[i+1]["reference_price"])
        outcomes.append({
          "forecast_ts":o.forecast_ts,"outcome_ts":o.realized_ts,
          "status":o.status,"realized_abs_bps":o.realized_abs_return_bps,
          "baseline_error_bps2":o.baseline_squared_error_bps2,
          "challenger_error_bps2":o.challenger_squared_error_bps2,
          "delta_bps2":o.delta_bps2,
        })
    return marks,frozen,outcomes


class H017IndependentAudit(unittest.TestCase):
    def test_empty_precommit_is_not_a_scientific_success(self):
        x=audit_h017(preregistered_at=START,observations=[],forecasts=[],outcomes=[])
        self.assertEqual(x.status,"NO_PROSPECTIVE_MARKS")
        self.assertEqual(x.expected_forecast_count,0)
        self.assertEqual(x.error_count,0)
        self.assertEqual(x.research_authority,"NOT_VALIDATED")

    def test_warmup_waits_for_33_new_prices(self):
        marks,frozen,outcomes=fixture(32)
        x=audit_h017(preregistered_at=START,observations=marks,
                     forecasts=frozen,outcomes=outcomes)
        self.assertEqual(x.status,"COLLECTING")
        self.assertEqual(x.expected_forecast_count,0)

    def test_valid_frozen_forecasts_and_next_mark_scores_reconcile(self):
        marks,frozen,outcomes=fixture()
        x=audit_h017(preregistered_at=START,observations=marks,
                     forecasts=frozen,outcomes=outcomes)
        self.assertEqual(x.status,"INTERNALLY_RECONCILED")
        self.assertEqual(x.error_count,0)
        self.assertEqual(x.expected_forecast_count,len(marks)-32)
        self.assertEqual(x.expected_outcome_count,len(marks)-33)
        self.assertEqual(len(x.canonical_sha256),64)
        y=audit_h017(preregistered_at=START,observations=marks,
                     forecasts=frozen,outcomes=outcomes)
        self.assertEqual(y.canonical_sha256,x.canonical_sha256)

    def test_modified_source_price_breaks_forecasts_and_fingerprint(self):
        marks,frozen,outcomes=fixture()
        original=audit_h017(preregistered_at=START,observations=marks,
                            forecasts=frozen,outcomes=outcomes)
        marks[29]["reference_price"]*=1.08
        modified=audit_h017(preregistered_at=START,observations=marks,
                            forecasts=frozen,outcomes=outcomes)
        self.assertEqual(modified.status,"DISCREPANCIES")
        self.assertNotEqual(modified.canonical_sha256,original.canonical_sha256)
        self.assertTrue(any("FROZEN_FORECAST_DIFFERS" in e for e in modified.errors))

    def test_fabricated_outcome_score_fails(self):
        marks,frozen,outcomes=fixture()
        outcomes[0]["delta_bps2"]+=5
        x=audit_h017(preregistered_at=START,observations=marks,
                     forecasts=frozen,outcomes=outcomes)
        self.assertEqual(x.status,"DISCREPANCIES")
        self.assertTrue(any("PAIRED_LOSS_ARITHMETIC_MISMATCH" in e for e in x.errors))

    def test_missing_forecast_or_next_score_is_detected(self):
        marks,frozen,outcomes=fixture()
        del frozen[0]
        del outcomes[0]
        x=audit_h017(preregistered_at=START,observations=marks,
                     forecasts=frozen,outcomes=outcomes)
        self.assertTrue(any("EXPECTED_FORECAST_NOT_WRITTEN" in e for e in x.errors))
        self.assertTrue(any("NEXT_SOURCE_EVENT_NOT_SCORED" in e for e in x.errors))

    def test_cross_gap_invalid_lookahead_does_not_get_credit(self):
        marks,frozen,outcomes=fixture()
        shifted=timedelta(minutes=9)
        for m in marks[26:]:
            m["market_ts"]+=shifted
        x=audit_h017(preregistered_at=START,observations=marks,
                     forecasts=frozen,outcomes=outcomes)
        self.assertEqual(x.status,"DISCREPANCIES")
        self.assertTrue(any("FORECAST_WITHOUT_33_ELIGIBLE_MARKS" in e
                            or "EXPECTED_FORECAST_NOT_WRITTEN" in e
                            for e in x.errors))

    def test_original_registration_clock_must_precede_any_observation(self):
        marks,frozen,outcomes=fixture()
        with self.assertRaisesRegex(ValueError,"SOURCE_NON_MONOTONIC_OR_PRECOMMIT"):
            audit_h017(preregistered_at=marks[0]["market_ts"],
                       observations=marks,forecasts=frozen,outcomes=outcomes)

    def test_worker_downtime_censored_event_is_auditable_not_a_win(self):
        marks,frozen,outcomes=fixture()
        # A frozen forecast at observation 33 had its NEXT actual source
        # event at index 33, while the worker resumed only at index 36.
        # This must be censored even though the intervening source still
        # exists in the canonical market event ledger.
        outcomes[0]["status"]="MISSED_WORKER_CENSORED"
        outcomes[0]["outcome_ts"]=marks[36]["market_ts"]
        for key in ("realized_abs_bps","baseline_error_bps2",
                    "challenger_error_bps2","delta_bps2"):
            outcomes[0][key]=None
        a=audit_h017(preregistered_at=START,observations=marks,
                     forecasts=frozen,outcomes=outcomes)
        self.assertEqual(a.missed_worker_outcomes,1)
        self.assertEqual(a.censored_outcomes,1)
        # An independent auditor still detects the missing regular live
        # forecasts if the worker had been disabled during that period.
        self.assertNotEqual(a.research_authority,"VALIDATED")
        self.assertFalse(any("WRONG_NEXT_EVENT" in x for x in a.errors))

    def test_forged_censored_late_win_or_unknown_source_is_rejected(self):
        marks,frozen,outcomes=fixture()
        outcomes[0]["status"]="MISSED_WORKER_CENSORED"
        outcomes[0]["outcome_ts"]=marks[36]["market_ts"]
        outcomes[0]["delta_bps2"]=15
        x=audit_h017(preregistered_at=START,observations=marks,
                     forecasts=frozen,outcomes=outcomes)
        self.assertTrue(any("WORKER_CENSOR_CONTAINS_FAKE_SCORE" in e
                            for e in x.errors))
        outcomes[0]["delta_bps2"]=None
        outcomes[0]["outcome_ts"]=marks[32]["market_ts"]
        x=audit_h017(preregistered_at=START,observations=marks,
                     forecasts=frozen,outcomes=outcomes)
        self.assertTrue(any("WORKER_CENSOR_HAS_NO_LATER" in e
                            for e in x.errors))


if __name__=="__main__":
    unittest.main()
