import unittest
from decimal import Decimal

from veto_intelligence.champion_challenger import StrategyStatus, evaluate_transition
from veto_intelligence.edge_decay_detector import EdgeObservation, assess_edge_decay
from veto_intelligence.kill_switch import KillSwitch, should_trip_kill_switch
from veto_intelligence.shadow_execution import (
    BookLevel,
    BookSnapshot,
    resolve_shadow_trade,
    simulate_market_fill,
)


class ShadowGovernanceTests(unittest.TestCase):
    def test_market_fill_walks_depth_and_computes_vwap(self):
        book = BookSnapshot(
            bids=[BookLevel(Decimal("99"), Decimal("2"))],
            asks=[BookLevel(Decimal("101"), Decimal("1")), BookLevel(Decimal("102"), Decimal("2"))],
        )
        fill = simulate_market_fill(book, side="BUY", quantity=Decimal("2"))
        self.assertEqual(fill.filled_qty, Decimal("2"))
        self.assertEqual(fill.vwap, Decimal("101.5"))
        self.assertEqual(fill.unfilled_qty, Decimal("0"))
        self.assertIsNotNone(fill.slippage_bps_vs_mid)
        self.assertGreater(fill.slippage_bps_vs_mid or Decimal("0"), Decimal("0"))

    def test_shadow_first_touch_stop_wins_and_costs_reduce_pnl(self):
        book = BookSnapshot(
            bids=[BookLevel(Decimal("99.9"), Decimal("10"))],
            asks=[BookLevel(Decimal("100.1"), Decimal("10"))],
        )
        fill = simulate_market_fill(book, side="BUY", quantity=Decimal("1"))
        result = resolve_shadow_trade(
            side="BUY",
            entry_fill=fill,
            stop_price=Decimal("99"),
            target_price=Decimal("103"),
            future_prices=[Decimal("100.5"), Decimal("98.8"), Decimal("104")],
            taker_fee_bps=Decimal("2"),
        )
        self.assertEqual(result.exit_reason, "STOP")
        self.assertEqual(result.exit_price, Decimal("99"))
        self.assertLess(result.net_pnl_usd, result.gross_pnl_usd)
        self.assertLess(result.mae_bps, Decimal("0"))

    def test_challenger_promotes_only_with_strong_evidence(self):
        status = StrategyStatus(
            "CHALLENGER",
            120,
            Decimal("3"),
            Decimal("0.56"),
            Decimal("0.82"),
            Decimal("2"),
            Decimal("40"),
        )
        decision = evaluate_transition(status)
        self.assertEqual(decision.action, "PROMOTE")
        self.assertEqual(decision.next_role, "CHAMPION")

    def test_champion_revokes_fast_on_recent_negative_edge(self):
        status = StrategyStatus(
            "CHAMPION",
            300,
            Decimal("4"),
            Decimal("0.58"),
            Decimal("0.90"),
            Decimal("-1"),
            Decimal("50"),
        )
        decision = evaluate_transition(status)
        self.assertEqual(decision.action, "REVOKE")
        self.assertEqual(decision.next_role, "REJECTED")

    def test_edge_decay_detects_recent_negative_relationship(self):
        baseline = [EdgeObservation(Decimal("3"), True, Decimal("0.70")) for _ in range(80)]
        recent = [EdgeObservation(Decimal("-1"), False, Decimal("0.70")) for _ in range(40)]
        assessment = assess_edge_decay(
            baseline + recent,
            baseline_n=80,
            recent_n=40,
            min_recent_n=30,
        )
        self.assertEqual(assessment.state, "DECAYED")
        self.assertLessEqual(assessment.recent_mean_bps, Decimal("0"))

    def test_kill_switch_fails_closed_and_requires_verified_recovery(self):
        should_trip, reason = should_trip_kill_switch(
            private_stream_stale=False,
            reconciliation_mismatch=True,
            unprotected_position=False,
            venue_critical=False,
            daily_loss_breached=False,
            proof_revoked=False,
            unknown_order_count=0,
        )
        self.assertTrue(should_trip)
        self.assertIn("reconciliation", reason or "")

        switch = KillSwitch()
        switch.activate(reason or "reconciliation failure")
        with self.assertRaises(PermissionError):
            switch.assert_clear()
        with self.assertRaises(PermissionError):
            switch.clear(recovery_verified=False)
        switch.clear(recovery_verified=True)
        switch.assert_clear()


if __name__ == "__main__":
    unittest.main()
