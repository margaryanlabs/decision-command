import unittest

from veto_intelligence.autonomous_research import ResearchRequirement, ResearchState, plan_research_cycle
from veto_intelligence.edge_accounting import EdgeAccountingInput, account_realized_edge
from veto_intelligence.execution_agent_v2 import build_execution_agent_plan
from veto_intelligence.execution_router import ExecutionPlan, ExecutionSlice
from veto_intelligence.hierarchical_kill_switch import KillSwitchState, evaluate_kill_switch
from veto_intelligence.market_simulator import StressScenario, evaluate_execution_stress
from veto_intelligence.meta_controller import MetaControlInput, StrategyAuthority, select_strategy_authority
from veto_intelligence.portfolio_brain import PortfolioExposure, ProposedExposure, evaluate_portfolio_brain
from veto_intelligence.strategy_lab import rank_strategies


class AutonomyStackTests(unittest.TestCase):
    def route(self):
        return ExecutionPlan(
            state="ROUTE",
            requested_notional_usd=5_000,
            routable_notional_usd=5_000,
            weighted_cost_bps=5.0,
            slices=(
                ExecutionSlice("binance", 3_000, 4.5, 0.9),
                ExecutionSlice("hyperliquid", 2_000, 5.8, 0.85),
            ),
            rejected_venues=(),
            reasons=(),
        )

    def candidates(self, regime="TREND", independence=0.8):
        samples = {
            "trend-follow-v1": "QUALIFIED",
            "breakout-v1": "OBSERVED",
            "liquidation-flow-v1": "OBSERVED",
            "funding-basis-v1": "OBSERVED",
            "vol-expansion-v1": "OBSERVED",
        }
        return rank_strategies(
            regime=regime,
            regime_confidence=0.82,
            data_quality=90,
            source_independence=independence,
            event_risk=0.20,
            red_team_disagreement=0.20,
            sample_status_by_strategy=samples,
        )

    def test_trend_can_reach_paper_but_crisis_is_risk_only(self):
        normal = select_strategy_authority(
            MetaControlInput("TREND", 0.82, "NORMAL", 90, 0.8, 0.2, 0.2, "CLEAN"),
            self.candidates(),
        )
        self.assertEqual(normal.authority, StrategyAuthority.PAPER)
        self.assertIsNotNone(normal.selected_strategy_id)

        crisis = select_strategy_authority(
            MetaControlInput("CRISIS", 0.9, "PRE_CRISIS", 95, 0.9, 0.1, 0.8, "CLEAN"),
            self.candidates(regime="CRISIS"),
        )
        self.assertEqual(crisis.authority, StrategyAuthority.BLOCKED)
        self.assertTrue(crisis.risk_only)

    def test_low_source_independence_never_gets_paper_authority(self):
        decision = select_strategy_authority(
            MetaControlInput("TREND", 0.82, "NORMAL", 90, 0.48, 0.2, 0.2, "CLEAN"),
            self.candidates(independence=0.48),
        )
        self.assertNotEqual(decision.authority, StrategyAuthority.PAPER)

    def test_stress_can_consume_edge_and_block_execution_agent(self):
        route = self.route()
        stress = evaluate_execution_stress(
            route,
            expected_edge_bps=20,
            scenario=StressScenario("GAP", adverse_gap_bps=100),
        )
        self.assertEqual(stress.state, "VETO")
        agent = build_execution_agent_plan(
            route,
            requested_notional_usd=5_000,
            stress_results=(stress,),
            volatility_risk=0.4,
        )
        self.assertEqual(agent.state, "WAIT")
        self.assertFalse(agent.paper_executable)

    def test_execution_agent_slices_paper_notional_when_stress_passes(self):
        route = self.route()
        stress = evaluate_execution_stress(route, expected_edge_bps=50, scenario=StressScenario("BASE"))
        self.assertEqual(stress.state, "PASS")
        agent = build_execution_agent_plan(
            route,
            requested_notional_usd=5_000,
            stress_results=(stress,),
            volatility_risk=0.2,
            maximum_child_notional_usd=1_000,
        )
        self.assertEqual(agent.state, "READY")
        self.assertEqual(sum(row.notional_usd for row in agent.child_slices), 5_000)
        self.assertGreaterEqual(len(agent.child_slices), 5)

    def test_portfolio_brain_vetoes_hidden_correlated_concentration(self):
        result = evaluate_portfolio_brain(
            (
                PortfolioExposure("ETH", 25_000),
                PortfolioExposure("SOL", 20_000),
            ),
            ProposedExposure("BTC", 20_000),
            equity_usd=100_000,
            correlations={("BTC", "ETH"): 0.9, ("BTC", "SOL"): 0.8},
            maximum_correlated_exposure_pct=55,
        )
        self.assertEqual(result.state, "VETO")
        self.assertEqual(result.size_multiplier, 0.0)

    def test_missing_correlation_coverage_fails_closed(self):
        result = evaluate_portfolio_brain(
            (PortfolioExposure("ETH", 10_000), PortfolioExposure("SOL", 10_000)),
            ProposedExposure("BTC", 5_000),
            equity_usd=100_000,
            correlations={("BTC", "ETH"): 0.8},
        )
        self.assertEqual(result.state, "WAIT")

    def test_edge_accounting_separates_execution_from_forecast_loss(self):
        execution_loss = account_realized_edge(EdgeAccountingInput(20, 4, 18, 19, 1.0))
        self.assertEqual(execution_loss.state, "POSITIVE")
        bad = account_realized_edge(EdgeAccountingInput(30, 4, 8, -20, 1.0))
        self.assertEqual(bad.state, "NEGATIVE")
        self.assertEqual(bad.dominant_loss_stage, "FORECAST")

    def test_hierarchical_kill_switch_can_quarantine_one_venue(self):
        state = KillSwitchState(venue_switches=frozenset({"binance"}))
        binance = evaluate_kill_switch(state, venue="binance", asset="BTC")
        bybit = evaluate_kill_switch(state, venue="bybit", asset="BTC")
        self.assertTrue(binance.blocked)
        self.assertTrue(binance.quarantined_venue)
        self.assertFalse(bybit.blocked)

    def test_fio_autonomous_research_prioritizes_blocked_and_contradictory_evidence(self):
        tasks = plan_research_cycle(
            (
                ResearchRequirement("pir-onchain", "onchain", "BLOCKED", 0, 0, 2),
                ResearchRequirement("pir-news", "events", "OPEN", 1, 1, 2),
            ),
            ResearchState("WATCH", 0.53, 0.47, 0.65, 2, 1, 0.48),
        )
        kinds = [row.task_type for row in tasks]
        self.assertIn("UNBLOCK_SOURCE", kinds)
        self.assertIn("RESOLVE_CONTRADICTION", kinds)
        self.assertIn("RED_TEAM", kinds)
        self.assertIn("SOURCE_DIVERSIFICATION", kinds)
        self.assertIn("CORROBORATE", kinds)


if __name__ == "__main__":
    unittest.main()
