import unittest

from veto_intelligence.admission import AdmissionResult
from veto_intelligence.algorithmic_bot import StrategyContract
from veto_intelligence.autonomy_orchestrator import AutonomyInputs, evaluate_autonomy
from veto_intelligence.bot_control import BotMode
from veto_intelligence.capital_allocation import CapitalAllocation
from veto_intelligence.execution_router import ExecutionPlan, ExecutionSlice
from veto_intelligence.portfolio_brain import PortfolioExposure


class AutonomyOrchestratorTests(unittest.TestCase):
    def admission(self):
        return AdmissionResult(
            decision="ENTER_LONG",
            direction="LONG",
            score=82.0,
            confidence=0.82,
            net_edge_bps=40.0,
            required_edge_bps=8.0,
            evidence_coverage=96.0,
            hard_vetoes=[],
            review_reasons=[],
            factors={},
            reevaluate_when=[],
        )

    def allocation(self):
        return CapitalAllocation(
            state="ALLOW",
            maximum_notional_usd=5_000,
            maximum_notional_pct_equity=5.0,
            binding_constraint="EXECUTION_CAPACITY",
            constraint_limits_usd={"EXECUTION_CAPACITY": 5_000},
            reasons=(),
        )

    def execution(self):
        return ExecutionPlan(
            state="ROUTE",
            requested_notional_usd=5_000,
            routable_notional_usd=5_000,
            weighted_cost_bps=5.0,
            slices=(ExecutionSlice("binance", 3_000, 4.5, 0.9), ExecutionSlice("hyperliquid", 2_000, 5.5, 0.86)),
            rejected_venues=(),
            reasons=(),
        )

    def inputs(self, **overrides):
        values = dict(
            requested_mode=BotMode.EXECUTION_AGENT,
            admission=self.admission(),
            allocation=self.allocation(),
            execution=self.execution(),
            reference_price=100.0,
            expected_edge_bps=150.0,
            strategy_contract=StrategyContract(stop_distance_bps=150, target_r_multiple=2, maximum_notional_usd=5_000),
            regime="TREND",
            regime_confidence=0.82,
            fio_state="NORMAL",
            data_quality=92.0,
            source_independence=0.82,
            red_team_disagreement=0.20,
            event_risk=0.20,
            market_safety="CLEAN",
            strategy_sample_status={"trend-follow-v1": "QUALIFIED", "breakout-v1": "OBSERVED", "liquidation-flow-v1": "OBSERVED", "funding-basis-v1": "OBSERVED", "vol-expansion-v1": "OBSERVED"},
            portfolio_existing=(PortfolioExposure("ETH", 5_000),),
            proposed_asset="BTC",
            portfolio_equity_usd=100_000,
            correlations={("BTC", "ETH"): 0.75},
            volatility_risk=0.30,
            kill_switch_engaged=False,
        )
        values.update(overrides)
        return AutonomyInputs(**values)

    def test_clean_stack_reaches_paper_execution_agent_plan(self):
        result = evaluate_autonomy(self.inputs())
        self.assertEqual(result.state, "READY")
        self.assertIsNotNone(result.algorithmic_order)
        self.assertTrue(result.algorithmic_order.paper_executable)
        self.assertIsNotNone(result.execution_agent)
        self.assertTrue(result.execution_agent.paper_executable)

    def test_meta_controller_blocks_crisis_before_order_planning(self):
        result = evaluate_autonomy(self.inputs(regime="CRISIS", fio_state="PRE_CRISIS", event_risk=0.85))
        self.assertEqual(result.state, "WAIT")
        self.assertIsNone(result.algorithmic_order)
        self.assertTrue(result.meta.risk_only)

    def test_kill_switch_stops_pipeline_before_portfolio_and_execution(self):
        result = evaluate_autonomy(self.inputs(kill_switch_engaged=True))
        self.assertEqual(result.state, "WAIT")
        self.assertIsNone(result.portfolio)
        self.assertIsNone(result.algorithmic_order)

    def test_hidden_portfolio_concentration_stops_pipeline(self):
        result = evaluate_autonomy(self.inputs(
            portfolio_existing=(PortfolioExposure("ETH", 30_000), PortfolioExposure("SOL", 25_000)),
            correlations={("BTC", "ETH"): 0.9, ("BTC", "SOL"): 0.85},
        ))
        self.assertEqual(result.state, "WAIT")
        self.assertIn(result.portfolio.state, {"WAIT", "VETO"})
        self.assertIsNone(result.algorithmic_order)


if __name__ == "__main__":
    unittest.main()
