from services.veto_intelligence.veto_intelligence.customer_health import CustomerHealthInputs, assess_customer_health


def base(**overrides):
    data=dict(
        contract_state="ACTIVE",
        sla_state="HEALTHY",
        renewal_state="RENEW",
        decision_quality_status="QUALIFIED",
        decision_quality_score=82.0,
        positive_net_edge_rate=0.62,
        user_utilization=0.65,
        account_utilization=0.60,
        asset_utilization=0.55,
        api_utilization=0.50,
        entitlement_breach_count=0,
        open_support_incidents=0,
    )
    data.update(overrides)
    return CustomerHealthInputs(**data)


def test_churn_risk_overrides_good_usage_and_quality():
    result=assess_customer_health(base(renewal_state="CHURN_RISK"))
    assert result.state == "CRITICAL"
    assert result.recommended_operator_action == "IMMEDIATE_ACCOUNT_REVIEW"


def test_sla_breach_is_critical():
    result=assess_customer_health(base(sla_state="BREACH"))
    assert result.state == "CRITICAL"


def test_missing_core_evidence_cannot_be_healthy():
    result=assess_customer_health(base(sla_state=None,renewal_state=None,decision_quality_status=None,decision_quality_score=None))
    assert result.state in {"WATCH","AT_RISK"}
    assert result.confidence == "LOW"


def test_expansion_signal_requires_healthy_account():
    result=assess_customer_health(base(renewal_state="EXPAND",user_utilization=0.9,account_utilization=0.9))
    assert result.state == "HEALTHY"
    assert result.recommended_operator_action == "EXPANSION_REVIEW"


def test_suspended_contract_is_critical():
    result=assess_customer_health(base(contract_state="SUSPENDED"))
    assert result.state == "CRITICAL"
    assert result.score == 0.0
