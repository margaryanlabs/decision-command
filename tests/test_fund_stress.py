from services.veto_intelligence.veto_intelligence.factor_mapper import map_factors
from services.veto_intelligence.veto_intelligence.fund_stress import StressPosition, StressScenario, run_fund_stress


def test_crypto_contagion_scenario_detects_shared_loss_path():
    positions = (
        StressPosition("desk-a", "trend", "BTC", 400_000, map_factors("BTC").exposures, 0.01, 1.0),
        StressPosition("desk-b", "equity", "MSTR", 300_000, map_factors("MSTR").exposures, 0.02, 1.4),
        StressPosition("desk-c", "equity", "COIN", 300_000, map_factors("COIN").exposures, 0.02, 1.2),
    )
    scenario = StressScenario(
        "BTC_CRYPTO_LIQUIDITY_SHOCK",
        {"BTC_BETA": -0.12, "CRYPTO_BETA": -0.10, "CRYPTO_EQUITY_BETA": -0.14, "LIQUIDITY_BETA": -0.05},
        liquidity_shock=0.015,
        margin_shock=0.08,
    )
    result = run_fund_stress(1_000_000, positions, scenario)
    assert result.total_pnl_usd < 0
    assert result.loss_pct_equity > 10
    assert result.state == "VETO"
    assert any("BTC_BETA" in path for path in result.contagion_paths)


def test_small_diversified_shock_can_remain_clear():
    positions = (
        StressPosition("a", "one", "BTC", 50_000, {"BTC_BETA": 1.0}),
        StressPosition("b", "two", "NVDA", 50_000, {"AI_CAPEX_BETA": 1.0}),
    )
    scenario = StressScenario("MILD", {"BTC_BETA": -0.02, "AI_CAPEX_BETA": -0.02})
    result = run_fund_stress(1_000_000, positions, scenario)
    assert result.state == "CLEAR"
