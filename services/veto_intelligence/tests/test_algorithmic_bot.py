import unittest

from veto_intelligence.admission import AdmissionResult
from veto_intelligence.algorithmic_bot import StrategyContract, plan_algorithmic_order
from veto_intelligence.bot_control import BotMode
from veto_intelligence.capital_allocation import CapitalAllocation
from veto_intelligence.execution_router import ExecutionPlan, ExecutionSlice


class AlgorithmicBotTests(unittest.TestCase):
    def admission(self, decision="ENTER_LONG", score=78.0, confidence=0.78, hard_vetoes=None):
        return AdmissionResult(
            decision=decision,
            direction="LONG" if decision == "ENTER_LONG" else "SHORT" if decision == "ENTER_SHORT" else None,
            score=score,
            confidence=confidence,
            net_edge_bps=8.0,
            required_edge_bps=6.0,
            evidence_coverage=100.0,
            hard_vetoes=list(hard_vetoes or []),
            review_reasons=[],
            factors={},
            reevaluate_when=[],
        )

    def allocation(self, maximum=8_000.0, state="ALLOW"):
        return CapitalAllocation(
            state=state,
            maximum_notional_usd=maximum,
            maximum_notional_pct_equity=8.0,
            binding_constraint="EXECUTION_CAPACITY",
            constraint_limits_usd={"EXECUTION_CAPACITY": maximum},
            reasons=(),
        )

    def execution(self, state="ROUTE", routable=6_000.0):
        slices = (
            ExecutionSlice("hyperliquid", min(4_000.0, routable), 4.0, 0.9),
            ExecutionSlice("binance", max(0.0, routable - 4_000.0), 5.0, 0.85),
        )
        return ExecutionPlan(
            state=state,
            requested_notional_usd=routable,
            routable_notional_usd=routable,
            weighted_cost_bps=4.4,
            slices=tuple(row for row in slices if row.notional_usd > 0),
            rejected_venues=(),
            reasons=() if state == "ROUTE" else ("EXECUTION_COST_ABOVE_POLICY",),
        )

    def test_long_plan_uses_existing_allocation_and_routing_caps(self):
        plan = plan_algorithmic_order(
            mode=BotMode.ALGORITHMIC_PAPER,
            admission=self.admission(),
            allocation=self.allocation(maximum=8_000),
            execution=self.execution(routable=6_000),
            reference_price=100.0,
            strategy=StrategyContract(stop_distance_bps=200, target_r_multiple=2, leverage=2, maximum_notional_usd=5_000),
        )
        self.assertEqual(plan.state, "READY")
        self.assertTrue(plan.paper_executable)
        self.assertEqual(plan.side, "BUY")
        self.assertEqual(plan.notional_usd, 5_000)
        self.assertAlmostEqual(plan.stop, 98.0)
        self.assertAlmostEqual(plan.target, 104.0)
        self.assertEqual(sum(row.notional_usd for row in plan.route_slices), 5_000)

    def test_short_plan_has_correct_geometry(self):
        plan = plan_algorithmic_order(
            mode=BotMode.EXECUTION_AGENT,
            admission=self.admission(decision="ENTER_SHORT"),
            allocation=self.allocation(),
            execution=self.execution(),
            reference_price=200.0,
            strategy=StrategyContract(stop_distance_bps=100, target_r_multiple=3, maximum_notional_usd=2_000),
        )
        self.assertEqual(plan.state, "READY")
        self.assertEqual(plan.side, "SELL")
        self.assertAlmostEqual(plan.stop, 202.0)
        self.assertAlmostEqual(plan.target, 194.0)

    def test_wait_or_veto_admission_never_becomes_order(self):
        for decision in ("WAIT", "VETO"):
            plan = plan_algorithmic_order(
                mode=BotMode.ALGORITHMIC_PAPER,
                admission=self.admission(decision=decision),
                allocation=self.allocation(),
                execution=self.execution(),
                reference_price=100.0,
                strategy=StrategyContract(stop_distance_bps=100, target_r_multiple=2),
            )
            self.assertEqual(plan.state, "WAIT")
            self.assertFalse(plan.paper_executable)
            self.assertEqual(plan.notional_usd, 0)

    def test_hard_veto_allocation_veto_and_bad_route_fail_closed(self):
        cases = [
            (self.admission(hard_vetoes=["EVENT_RISK_WINDOW"]), self.allocation(), self.execution()),
            (self.admission(), self.allocation(maximum=0, state="VETO"), self.execution()),
            (self.admission(), self.allocation(), self.execution(state="WAIT")),
        ]
        for admission, allocation, execution in cases:
            plan = plan_algorithmic_order(
                mode=BotMode.EXECUTION_AGENT,
                admission=admission,
                allocation=allocation,
                execution=execution,
                reference_price=100.0,
                strategy=StrategyContract(stop_distance_bps=150, target_r_multiple=2),
            )
            self.assertEqual(plan.state, "WAIT")
            self.assertFalse(plan.paper_executable)

    def test_signal_and_guarded_live_modes_have_no_paper_order_authority(self):
        for mode in (BotMode.SIGNAL_ONLY, BotMode.GUARDED_LIVE):
            plan = plan_algorithmic_order(
                mode=mode,
                admission=self.admission(),
                allocation=self.allocation(),
                execution=self.execution(),
                reference_price=100.0,
                strategy=StrategyContract(stop_distance_bps=100, target_r_multiple=2),
            )
            self.assertEqual(plan.state, "BLOCKED")
            self.assertFalse(plan.paper_executable)


if __name__ == "__main__":
    unittest.main()
