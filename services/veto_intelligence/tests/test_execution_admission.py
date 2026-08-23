import unittest
from decimal import Decimal

from veto_intelligence.capital_governor import CapitalDirective, CapitalMode
from veto_intelligence.cross_venue_router import ExecutionRoute, VenueAllocation
from veto_intelligence.execution_admission import evaluate_execution_admission
from veto_intelligence.portfolio_circuit_breaker import PortfolioCircuitState
from veto_intelligence.proof_firewall import MaximumExecutionStage, ProofFirewallDirective


class ExecutionAdmissionTests(unittest.TestCase):
    def route(self, *, planned="10000", residual="0", state="ROUTE"):
        planned_d = Decimal(planned)
        residual_d = Decimal(residual)
        allocations = () if planned_d <= 0 else (
            VenueAllocation("Bybit", planned_d, Decimal("5"), Decimal("5.5")),
        )
        return ExecutionRoute(
            state,
            allocations,
            planned_d,
            residual_d,
            Decimal("5") if planned_d > 0 else Decimal("0"),
            "TEST_ROUTE",
        )

    def proof(self, stage=MaximumExecutionStage.LIVE_CANARY, valid=True):
        return ProofFirewallDirective(stage, valid, ())

    def capital(self, mode=CapitalMode.NORMAL, multiplier=1.0, allow=True):
        return CapitalDirective(mode, multiplier, allow, ())

    def portfolio(self, action="ALLOW"):
        return PortfolioCircuitState(
            action,
            "TEST",
            Decimal("0.01"),
            Decimal("0.01"),
            Decimal("0.005"),
        )

    def test_all_layers_green_allows_execution(self):
        admission = evaluate_execution_admission(
            proof=self.proof(),
            capital=self.capital(),
            portfolio=self.portfolio(),
            route=self.route(),
        )
        self.assertEqual(admission.state, "ALLOW")
        self.assertEqual(admission.risk_multiplier, 1.0)

    def test_invalid_proof_blocks_capital_execution(self):
        admission = evaluate_execution_admission(
            proof=self.proof(MaximumExecutionStage.PAPER, False),
            capital=self.capital(),
            portfolio=self.portfolio(),
            route=self.route(),
        )
        self.assertEqual(admission.state, "BLOCK")
        self.assertIn("PROOF_FIREWALL_NOT_VALID_FOR_CAPITAL", admission.reason_codes)

    def test_shadow_only_invalid_proof_is_simulation_only(self):
        admission = evaluate_execution_admission(
            proof=self.proof(MaximumExecutionStage.SHADOW, False),
            capital=self.capital(),
            portfolio=self.portfolio(),
            route=self.route(),
        )
        self.assertEqual(admission.state, "BLOCK")
        self.assertEqual(admission.risk_multiplier, 0.0)
        self.assertIn("PROOF_FIREWALL_NOT_VALID_FOR_CAPITAL", admission.reason_codes)

    def test_portfolio_halt_blocks_new_risk(self):
        admission = evaluate_execution_admission(
            proof=self.proof(),
            capital=self.capital(),
            portfolio=self.portfolio("HALT_NEW_RISK"),
            route=self.route(),
        )
        self.assertEqual(admission.state, "BLOCK")
        self.assertIn("PORTFOLIO_NEW_RISK_HALTED", admission.reason_codes)

    def test_no_safe_route_holds_execution(self):
        admission = evaluate_execution_admission(
            proof=self.proof(),
            capital=self.capital(),
            portfolio=self.portfolio(),
            route=self.route(planned="0", residual="10000", state="HOLD"),
        )
        self.assertEqual(admission.state, "HOLD")
        self.assertEqual(admission.risk_multiplier, 0.0)

    def test_partial_safe_capacity_reduces_risk(self):
        admission = evaluate_execution_admission(
            proof=self.proof(),
            capital=self.capital(),
            portfolio=self.portfolio(),
            route=self.route(planned="5000", residual="5000", state="ROUTE"),
        )
        self.assertEqual(admission.state, "REDUCE")
        self.assertEqual(admission.risk_multiplier, 0.5)
        self.assertIn("SAFE_CAPACITY_PARTIAL_ONLY", admission.reason_codes)

    def test_capital_reduction_and_route_capacity_compound(self):
        admission = evaluate_execution_admission(
            proof=self.proof(MaximumExecutionStage.ASSISTED),
            capital=self.capital(CapitalMode.REDUCED, 0.5, True),
            portfolio=self.portfolio(),
            route=self.route(planned="5000", residual="5000", state="ROUTE"),
        )
        self.assertEqual(admission.state, "REDUCE")
        self.assertEqual(admission.risk_multiplier, 0.25)
        self.assertIn("PROOF_CAPPED_AT_ASSISTED", admission.reason_codes)
        self.assertIn("CAPITAL_GOVERNOR_REDUCED", admission.reason_codes)


if __name__ == "__main__":
    unittest.main()
