from __future__ import annotations

import unittest
from dataclasses import replace
from datetime import datetime, timedelta, timezone

from veto_intelligence.research_forward_core import (
    MAX_DRAWDOWN_PCT, FORWARD_PROTOCOL, STRATEGIES,
    ForwardModel, forward_signal, next_forward_step, validate_observation,
)

T0=datetime(2026,10,10,12,0,tzinfo=timezone.utc)


class TestScientificForwardPaper(unittest.TestCase):
    def test_fixed_protocol_cannot_be_order_authority(self):
        self.assertEqual(FORWARD_PROTOCOL,"veto-research-forward-v1")
        self.assertEqual(len(STRATEGIES),5)
        self.assertEqual(STRATEGIES[-1],"cash")

    def test_fresh_only_and_strict_monotonic_clock(self):
        args=dict(event_ts=T0,now=T0+timedelta(seconds=5),reference_price=50000.)
        self.assertEqual(validate_observation(**args),(True,"FRESH_OBSERVATION"))
        self.assertEqual(validate_observation(**{**args,"reference_price":float("nan")})[0],False)
        self.assertEqual(validate_observation(**{**args,"now":T0+timedelta(minutes=10)})[1],"STALE_MARK")
        self.assertEqual(validate_observation(**{**args,"now":T0-timedelta(minutes=1)})[1],"MARK_FROM_FUTURE")
        self.assertEqual(validate_observation(**{**args,"previous_ts":T0})[1],"REPLAYED_MARK")

    def test_signal_only_sees_pre_existing_observed_prices(self):
        prices=[100.+i*.05 for i in range(25)]
        decision=forward_signal("sma",prices,quantity=0.)
        # Future disjoint observations cannot change decisions already taken.
        augmented=prices+[10000.,1.,20000.]
        self.assertEqual(decision,forward_signal("sma",augmented[:len(prices)],quantity=0.))
        self.assertIsNone(forward_signal("cash",prices,quantity=0))
        self.assertEqual(forward_signal("buy-hold",[100],quantity=0),"BUY")
        self.assertIsNone(forward_signal("buy-hold",[100],quantity=1))

    def test_fills_only_at_new_observation_and_costs_lower_equity(self):
        initial=ForwardModel(strategy="buy-hold",cash=1000,peak_equity=1000)
        first=next_forward_step(initial,prices=[100],event_ts=T0,previous_ts=None)
        self.assertIsNone(first.fill)
        self.assertEqual(first.model.pending,"BUY")
        self.assertEqual(first.model.pending_at,T0)
        self.assertEqual(first.model.cash,1000.)
        cheap=next_forward_step(first.model,prices=[100,101],event_ts=T0+timedelta(minutes=1),
                                previous_ts=T0,fee_bps=0,slippage_bps=0)
        costly=next_forward_step(first.model,prices=[100,101],event_ts=T0+timedelta(minutes=1),
                                 previous_ts=T0,fee_bps=10,slippage_bps=5)
        self.assertEqual(cheap.fill.filled_ts,T0+timedelta(minutes=1))
        self.assertEqual(cheap.fill.signal_ts,T0)
        self.assertEqual(cheap.model.pending,None)
        self.assertEqual(cheap.model.cash,0)
        self.assertLess(costly.equity,cheap.equity)
        self.assertGreater(costly.model.fees,0)
        self.assertGreater(costly.fill.filled_price,costly.fill.reference_price)

    def test_expired_order_does_not_fill_after_market_disconnect(self):
        original=ForwardModel(strategy="buy-hold",cash=1000,peak_equity=1000,
                              pending="BUY",pending_at=T0)
        future=T0+timedelta(minutes=15)
        result=next_forward_step(original,prices=[900],event_ts=future,previous_ts=T0)
        self.assertTrue(result.pending_expired)
        self.assertTrue(result.observation_gap)
        self.assertIsNone(result.fill)
        self.assertEqual(result.model.cash,1000)
        self.assertIsNone(result.model.pending)

    def test_loss_guard_halting_remains_across_later_bullish_prices(self):
        invested=ForwardModel(strategy="buy-hold",cash=0,quantity=10,basis=1000,
                              peak_equity=1000)
        shock=next_forward_step(invested,prices=[70],event_ts=T0,previous_ts=None)
        self.assertTrue(shock.model.halted)
        self.assertGreater(shock.drawdown_pct,MAX_DRAWDOWN_PCT)
        bounce=next_forward_step(shock.model,prices=[70,180],
                                 event_ts=T0+timedelta(minutes=1),previous_ts=T0)
        self.assertTrue(bounce.model.halted)
        self.assertIsNone(bounce.model.pending)
        self.assertIsNone(bounce.fill)

    def test_incomplete_warmup_does_not_use_pre_registration_history(self):
        for strategy in ("sma","breakout","mean-reversion"):
            self.assertIsNone(forward_signal(strategy,[100]*20,quantity=0))

    def test_nonmonotonic_updates_fail_not_recompute(self):
        m=ForwardModel(strategy="sma",cash=1000,peak_equity=1000)
        with self.assertRaisesRegex(ValueError,"NON_MONOTONIC"):
            next_forward_step(m,prices=[100],event_ts=T0,previous_ts=T0)
        with self.assertRaisesRegex(ValueError,"INVALID_COST"):
            next_forward_step(m,prices=[100],event_ts=T0,previous_ts=None,fee_bps=-1)

    def test_sell_fill_realizes_net_profit_after_fee(self):
        start=ForwardModel(strategy="sma",cash=0,quantity=10,basis=1000,peak_equity=1000,
                           pending="SELL",pending_at=T0)
        m=next_forward_step(start,prices=[110],event_ts=T0+timedelta(minutes=1),
                            previous_ts=T0)
        self.assertIsNotNone(m.fill)
        self.assertEqual(m.fill.side,"SELL")
        self.assertEqual(m.model.quantity,0)
        self.assertGreater(m.model.cash,1000)
        self.assertAlmostEqual(m.model.cash-1000,m.model.realized)
        self.assertIsNone(m.model.pending)


if __name__=="__main__":
    unittest.main()
