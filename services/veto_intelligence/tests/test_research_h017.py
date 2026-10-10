from __future__ import annotations

import math
import unittest
from datetime import datetime,timedelta,timezone
from veto_intelligence.research_h017_core import (
    HYPOTHESIS_ID,PROTOCOL,WARMUP_RETURNS,
    MIN_GAP_SECONDS,MAX_GAP_SECONDS,
    ForwardVolForecast,make_h017_forecast,score_h017_forecast,decide_h017_outcome,
)

T0=datetime(2026,10,10,10,0,tzinfo=timezone.utc)


def series(n:int=40, *,first:datetime=T0,interval:int=60):
    return [(first+timedelta(seconds=i*interval),
             80000*(1+0.0005*(i%7))*(1+0.000025*i))
            for i in range(n)]


class H017CoreTests(unittest.TestCase):
    def test_identity_protocol(self):
        self.assertEqual(PROTOCOL,"financial-frontier-h017-v1")
        self.assertEqual(HYPOTHESIS_ID,"H017_BTC_VOLATILITY_ADAPTIVE_8_VS_32")
        self.assertEqual(WARMUP_RETURNS,32)

    def test_requires_33_new_marks_and_never_uses_precommit_prices(self):
        obs=series(40)
        registered=T0-timedelta(seconds=1)
        self.assertIsNone(make_h017_forecast(obs[:32],preregistered_at=registered))
        forecast=make_h017_forecast(obs[:33],preregistered_at=registered)
        self.assertIsNotNone(forecast)
        self.assertEqual(forecast.timestamp,obs[32][0])
        with self.assertRaisesRegex(ValueError,"H017_BEFORE_PREREGISTRATION"):
            make_h017_forecast(obs,preregistered_at=T0)

    def test_future_perturbation_cannot_change_past_forecast(self):
        obs=series()
        earlier=make_h017_forecast(obs[:33],preregistered_at=T0-timedelta(seconds=1))
        mutated=obs[:33]+[(obs[33][0],9999999999)]+obs[34:]
        self.assertEqual(earlier,make_h017_forecast(mutated[:33],
            preregistered_at=T0-timedelta(seconds=1)))

    def test_forecast_scored_only_against_next_new_observation(self):
        obs=series()
        f=make_h017_forecast(obs[:33],preregistered_at=T0-timedelta(seconds=1))
        self.assertGreaterEqual(f.baseline_abs_return_bps,0)
        self.assertGreaterEqual(f.challenger_abs_return_bps,0)
        out=score_h017_forecast(f,observed_ts=obs[33][0],
                                 observed_price=obs[33][1])
        self.assertEqual(out.status,"SCORED")
        self.assertAlmostEqual(out.delta_bps2,
            out.baseline_squared_error_bps2-out.challenger_squared_error_bps2)
        self.assertEqual(out.forecast_ts,obs[32][0])
        with self.assertRaisesRegex(ValueError,"H017_OUTCOME_NOT_AFTER_FORECAST"):
            score_h017_forecast(f,observed_ts=obs[32][0],observed_price=obs[33][1])

    def test_large_gap_censors_instead_of_scoring(self):
        obs=series()
        f=make_h017_forecast(obs[:33],preregistered_at=T0-timedelta(seconds=1))
        missed=score_h017_forecast(f,
                observed_ts=f.timestamp+timedelta(seconds=600),observed_price=10000)
        self.assertEqual(missed.status,"GAP_CENSORED")
        self.assertIsNone(missed.delta_bps2)
        self.assertIsNone(missed.realized_abs_return_bps)

    def test_missed_window_resets_warmup_instead_of_backfilling(self):
        obs=series(33)
        displaced=obs[:21]+[(ts+timedelta(minutes=20),p) for ts,p in obs[21:]]
        self.assertIsNone(make_h017_forecast(displaced,preregistered_at=T0-timedelta(seconds=1)))

    def test_duplicate_timestamp_and_untrusted_price_fail_closed(self):
        obs=series(33)
        obs[8]=(obs[7][0],obs[8][1])
        with self.assertRaisesRegex(ValueError,"H017_NON_MONOTONIC_MARKS"):
            make_h017_forecast(obs,preregistered_at=T0-timedelta(seconds=1))
        obs=series(33)
        obs[9]=(obs[9][0],float("nan"))
        with self.assertRaisesRegex(ValueError,"H017_INVALID_MARKET_PRICE"):
            make_h017_forecast(obs,preregistered_at=T0-timedelta(seconds=1))

    def test_censor_for_fast_or_duplicate_interval(self):
        f=ForwardVolForecast(T0,80000,5,4)
        r=score_h017_forecast(f,observed_ts=T0+timedelta(seconds=20),
                               observed_price=80050)
        self.assertEqual(r.status,"GAP_CENSORED")
        r=score_h017_forecast(f,observed_ts=T0+timedelta(seconds=150),
                               observed_price=80050)
        self.assertEqual(r.status,"SCORED")

    def test_sign_of_delta_means_lower_challenger_error_but_not_validated(self):
        f=ForwardVolForecast(T0,80000,10,2)
        actual=80000*math.exp(2.0/10000)
        r=score_h017_forecast(f,observed_ts=T0+timedelta(seconds=61),observed_price=actual)
        self.assertGreater(r.delta_bps2,0)
        self.assertGreater(r.baseline_squared_error_bps2,r.challenger_squared_error_bps2)

    def test_resumed_worker_marks_missed_intermediate_outcome_with_no_score(self):
        seen=series(37)
        frozen=make_h017_forecast(seen[:33],preregistered_at=T0-timedelta(seconds=1))
        missed=decide_h017_outcome(
            frozen,first_unseen_source_ts=seen[33][0],
            observed_ts=seen[36][0],observed_price=seen[36][1],
        )
        self.assertEqual(missed.status,"MISSED_WORKER_CENSORED")
        self.assertEqual(missed.forecast_ts,seen[32][0])
        self.assertEqual(missed.realized_ts,seen[36][0])
        self.assertIsNone(missed.baseline_squared_error_bps2)
        self.assertIsNone(missed.challenger_squared_error_bps2)
        self.assertIsNone(missed.delta_bps2)

    def test_uninterrupted_worker_still_scores_exact_first_next_mark(self):
        seen=series(34)
        frozen=make_h017_forecast(seen[:33],preregistered_at=T0-timedelta(seconds=1))
        outcome=decide_h017_outcome(
            frozen,first_unseen_source_ts=seen[33][0],
            observed_ts=seen[33][0],observed_price=seen[33][1],
        )
        self.assertEqual(outcome.status,"SCORED")
        self.assertIsNotNone(outcome.delta_bps2)

    def test_resume_disallows_unknown_or_preceding_source_successor(self):
        seen=series(34)
        frozen=make_h017_forecast(seen[:33],preregistered_at=T0-timedelta(seconds=1))
        with self.assertRaisesRegex(ValueError,"H017_INVALID_SOURCE_SUCCESSION"):
            decide_h017_outcome(
                frozen,first_unseen_source_ts=seen[31][0],
                observed_ts=seen[33][0],observed_price=seen[33][1],
            )
        with self.assertRaisesRegex(ValueError,"H017_INVALID_SOURCE_SUCCESSION"):
            decide_h017_outcome(
                frozen,first_unseen_source_ts=seen[33][0],
                observed_ts=seen[32][0],observed_price=seen[33][1],
            )


if __name__=="__main__":
    unittest.main()
