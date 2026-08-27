from services.veto_intelligence.veto_intelligence.capital_allocation import AllocationContext, allocate_capital


def test_factor_concentration_can_bind_allocation():
    result = allocate_capital(AllocationContext(
        equity_usd=1_000_000,
        current_gross_notional_usd=500_000,
        maximum_gross_leverage=2.0,
        current_factor_exposures={"BTC_BETA": 0.8},
        maximum_factor_abs=1.0,
        proposed_factor_exposures={"BTC_BETA": 1.0},
        stress_loss_budget_pct=0.08,
        proposed_stress_loss_pct_per_1x_equity=0.20,
        execution_capacity_usd=1_000_000,
    ))
    assert result.binding_constraint == "FACTOR_CONCENTRATION"
    assert result.maximum_notional_usd == 200_000


def test_personal_veto_can_reduce_capacity_to_zero():
    result = allocate_capital(AllocationContext(
        equity_usd=1_000_000,
        current_gross_notional_usd=0,
        maximum_gross_leverage=2.0,
        current_factor_exposures={},
        maximum_factor_abs=1.0,
        proposed_factor_exposures={"BTC_BETA": 0.5},
        stress_loss_budget_pct=0.10,
        proposed_stress_loss_pct_per_1x_equity=0.10,
        execution_capacity_usd=500_000,
        personal_risk_state="VETO",
        personal_risk_confidence=0.8,
    ))
    assert result.state == "VETO"
    assert result.maximum_notional_usd == 0
    assert result.binding_constraint == "PERSONAL_EDGE"


def test_wait_personal_state_halves_base_capacity():
    result = allocate_capital(AllocationContext(
        equity_usd=1_000_000,
        current_gross_notional_usd=0,
        maximum_gross_leverage=2.0,
        current_factor_exposures={},
        maximum_factor_abs=1.0,
        proposed_factor_exposures={"BTC_BETA": 0.5},
        stress_loss_budget_pct=0.10,
        proposed_stress_loss_pct_per_1x_equity=0.10,
        execution_capacity_usd=400_000,
        personal_risk_state="WAIT",
        personal_risk_confidence=0.7,
    ))
    assert result.maximum_notional_usd == 200_000
