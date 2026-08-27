from services.veto_intelligence.veto_intelligence.renewal_intelligence import RenewalInputs, assess_renewal


def base(**overrides):
    values=dict(
        contract_state="ACTIVE", sla_state="HEALTHY", renewal_risk="LOW",
        user_utilization=0.4, account_utilization=0.4, asset_utilization=0.4,
        api_utilization=0.4, decision_quality_status="QUALIFIED",
        decision_quality_score=80.0, positive_net_edge_rate=0.60,
        entitlement_breach_count=0,
    )
    values.update(overrides)
    return RenewalInputs(**values)


def test_healthy_qualified_contract_recommends_renewal():
    assert assess_renewal(base()).state == "RENEW"


def test_near_limit_usage_recommends_expansion():
    result=assess_renewal(base(user_utilization=0.9, api_utilization=0.85))
    assert result.state == "EXPAND"
    assert set(result.expansion_candidates) == {"users","api_capacity"}


def test_sla_breach_is_churn_risk():
    assert assess_renewal(base(sla_state="BREACH", renewal_risk="HIGH")).state == "CHURN_RISK"


def test_at_risk_sla_blocks_expansion():
    result=assess_renewal(base(sla_state="AT_RISK", user_utilization=0.95))
    assert result.state == "HOLD"


def test_low_quality_never_gets_renew_or_expand():
    assert assess_renewal(base(decision_quality_score=55.0)).state == "HOLD"
