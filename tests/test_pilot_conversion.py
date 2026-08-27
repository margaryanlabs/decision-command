from services.veto_intelligence.veto_intelligence.pilot_conversion import (
    PilotCommercialInputs,
    recommend_commercial_contract,
)


def base(**overrides):
    data = dict(
        verified_24h_outcomes=60,
        attribution_status="ATTRIBUTED",
        false_veto_count=5,
        true_veto_count=20,
        mean_realized_net_edge_bps=12.0,
        positive_net_edge_rate=0.62,
        active_users=3,
        requested_assets=3,
        requested_accounts=1,
        requested_modules=("DECISION","FIO","RISK"),
    )
    data.update(overrides)
    return PilotCommercialInputs(**data)


def test_unattributed_pilot_cannot_convert():
    result = recommend_commercial_contract(base(attribution_status="INSUFFICIENT"))
    assert result.status == "HOLD"
    assert result.annual_price_usd is None


def test_small_verified_sample_cannot_convert():
    result = recommend_commercial_contract(base(verified_24h_outcomes=8))
    assert result.status == "HOLD"


def test_bad_false_veto_rate_blocks_conversion():
    result = recommend_commercial_contract(base(false_veto_count=15,true_veto_count=10))
    assert result.status == "HOLD"


def test_successful_small_scope_gets_starter_review_price():
    result = recommend_commercial_contract(base())
    assert result.status == "READY_FOR_COMMERCIAL_REVIEW"
    assert result.pricing_tier == "INSTITUTIONAL_STARTER"
    assert result.annual_price_usd == 36000


def test_larger_scope_uses_scope_pricing_not_performance_fee():
    result = recommend_commercial_contract(base(active_users=12,requested_assets=8,requested_accounts=10,requested_modules=("DECISION","FIO","RISK","EXECUTION","FUND","DILIGENCE","API")))
    assert result.status == "READY_FOR_COMMERCIAL_REVIEW"
    assert result.pricing_tier == "INSTITUTIONAL_ENTERPRISE"
    assert result.annual_price_usd > 180000
    assert "scope-based" in result.reasons[1]
