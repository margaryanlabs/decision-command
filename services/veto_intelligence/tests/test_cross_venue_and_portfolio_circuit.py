import unittest
from decimal import Decimal

from veto_intelligence.cross_venue_router import VenueQuote, route_cross_venue_execution
from veto_intelligence.portfolio_circuit_breaker import evaluate_portfolio_circuit


class CrossVenueAndPortfolioCircuitTests(unittest.TestCase):
    def quote(
        self,
        name: str,
        *,
        spread: str = "1",
        fee: str = "2",
        slip: str = "1",
        impact: str = "1",
        latency: str = "20",
        health: str = "0.95",
        confidence: str = "0.90",
        capacity: str = "100000",
        provenance: str | None = None,
    ) -> VenueQuote:
        return VenueQuote(
            name,
            Decimal(spread),
            Decimal(fee),
            Decimal(slip),
            Decimal(impact),
            Decimal(latency),
            Decimal(health),
            Decimal(confidence),
            Decimal(capacity),
            provenance or f"prov-{name}",
        )

    def test_total_cost_beats_best_spread_only(self):
        route = route_cross_venue_execution(
            requested_notional_usd=Decimal("10000"),
            venues=(
                self.quote("Binance", spread="0.5", slip="4", impact="3"),
                self.quote("Bybit", spread="1", slip="1", impact="1"),
            ),
            max_venue_fraction=Decimal("1"),
        )
        self.assertEqual(route.state, "ROUTE")
        self.assertEqual(route.allocations[0].venue, "Bybit")

    def test_unhealthy_venue_is_not_used_even_if_cheaper(self):
        route = route_cross_venue_execution(
            requested_notional_usd=Decimal("10000"),
            venues=(
                self.quote("Binance", spread="0.1", health="0.40"),
                self.quote("OKX", spread="1.2", health="0.95"),
            ),
            max_venue_fraction=Decimal("1"),
        )
        self.assertEqual(route.allocations[0].venue, "OKX")

    def test_split_respects_concentration_limit(self):
        route = route_cross_venue_execution(
            requested_notional_usd=Decimal("100000"),
            venues=(self.quote("Binance"), self.quote("Bybit", spread="1.1")),
            max_venue_fraction=Decimal("0.60"),
        )
        self.assertEqual(route.state, "SPLIT")
        self.assertEqual(sum(row.notional_usd for row in route.allocations), Decimal("100000"))
        self.assertLessEqual(max(row.notional_usd for row in route.allocations), Decimal("60000"))

    def test_residual_is_held_when_safe_capacity_is_insufficient(self):
        route = route_cross_venue_execution(
            requested_notional_usd=Decimal("100000"),
            venues=(
                self.quote("Binance", capacity="20000"),
                self.quote("Bybit", capacity="30000"),
            ),
        )
        self.assertEqual(route.planned_notional_usd, Decimal("50000"))
        self.assertEqual(route.unallocated_notional_usd, Decimal("50000"))
        self.assertIn("RESIDUAL_HELD", route.reason)

    def test_duplicate_provenance_blocks_route(self):
        route = route_cross_venue_execution(
            requested_notional_usd=Decimal("10000"),
            venues=(
                self.quote("Binance", provenance="same"),
                self.quote("Bybit", provenance="same"),
            ),
        )
        self.assertEqual(route.state, "BLOCK")
        self.assertEqual(route.reason, "NON_INDEPENDENT_PROVENANCE")

    def test_execution_cost_ceiling_can_hold_trade(self):
        route = route_cross_venue_execution(
            requested_notional_usd=Decimal("10000"),
            venues=(self.quote("Bybit", fee="8", slip="5", impact="5"),),
            max_venue_fraction=Decimal("1"),
            maximum_weighted_cost_bps=Decimal("10"),
        )
        self.assertEqual(route.state, "HOLD")
        self.assertEqual(route.reason, "WEIGHTED_EXECUTION_COST_ABOVE_POLICY")

    def test_portfolio_circuit_halts_new_risk_on_expected_shortfall(self):
        state = evaluate_portfolio_circuit(
            equity_usd=Decimal("100000"),
            high_watermark_equity_usd=Decimal("102000"),
            daily_start_equity_usd=Decimal("100500"),
            expected_shortfall_fraction=Decimal("0.05"),
        )
        self.assertEqual(state.action, "HALT_NEW_RISK")
        self.assertIn("EXPECTED_SHORTFALL_BREACH", state.reason)

    def test_portfolio_circuit_flattens_on_emergency_drawdown(self):
        state = evaluate_portfolio_circuit(
            equity_usd=Decimal("87000"),
            high_watermark_equity_usd=Decimal("100000"),
            daily_start_equity_usd=Decimal("90000"),
            expected_shortfall_fraction=Decimal("0.02"),
        )
        self.assertEqual(state.action, "FLATTEN")
        self.assertEqual(state.reason, "EMERGENCY_DRAWDOWN_BREACH")

    def test_negative_expected_shortfall_is_rejected(self):
        with self.assertRaises(ValueError):
            evaluate_portfolio_circuit(
                equity_usd=Decimal("100000"),
                high_watermark_equity_usd=Decimal("100000"),
                daily_start_equity_usd=Decimal("100000"),
                expected_shortfall_fraction=Decimal("-0.01"),
            )


if __name__ == "__main__":
    unittest.main()
