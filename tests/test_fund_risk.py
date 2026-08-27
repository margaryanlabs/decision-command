from services.veto_intelligence.veto_intelligence.factor_mapper import map_factors
from services.veto_intelligence.veto_intelligence.fund_risk import FundPosition, assess_fund_risk


def test_crypto_positions_reveal_shared_beta():
    positions = (
        FundPosition("desk-a", "trend", "BTC", 400_000, map_factors("BTC").exposures),
        FundPosition("desk-b", "equity", "MSTR", 300_000, map_factors("MSTR").exposures),
        FundPosition("desk-c", "equity", "COIN", 300_000, map_factors("COIN").exposures),
    )
    result = assess_fund_risk(1_000_000, positions)
    assert result.factor_exposures["BTC_BETA"] > 0.9
    assert result.hidden_concentration is True
    assert result.state in {"WATCH", "VETO"}


def test_diversified_small_positions_do_not_force_veto():
    positions = (
        FundPosition("a", "one", "BTC", 50_000, {"BTC_BETA": 1.0}),
        FundPosition("b", "two", "NVDA", 50_000, {"AI_CAPEX_BETA": 1.0}),
    )
    result = assess_fund_risk(1_000_000, positions)
    assert result.state == "CLEAR"
