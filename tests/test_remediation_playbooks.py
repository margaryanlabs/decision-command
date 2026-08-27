from services.veto_intelligence.veto_intelligence.remediation_playbooks import recommend_remediation


def test_sla_breach_has_top_precedence():
    rec = recommend_remediation({"sla_state":"BREACH","renewal_state":"CHURN_RISK","health_state":"CRITICAL","entitlement_breaches":3,"value_status":"NEGATIVE"})
    assert rec is not None
    assert rec.playbook_id == "SLA_BREACH_RECOVERY"
    assert rec.severity == "HIGH"


def test_churn_risk_precedes_entitlement_pressure():
    rec = recommend_remediation({"renewal_state":"CHURN_RISK","health_state":"AT_RISK","entitlement_breaches":2,"value_status":"NEGATIVE"})
    assert rec is not None
    assert rec.playbook_id == "CHURN_RISK_RECOVERY"


def test_entitlement_pressure_precedes_value_dropoff():
    rec = recommend_remediation({"entitlement_breaches":1,"value_status":"NEGATIVE"})
    assert rec is not None
    assert rec.playbook_id == "ENTITLEMENT_PRESSURE"


def test_stable_account_gets_no_recommendation():
    rec = recommend_remediation({"sla_state":"HEALTHY","renewal_state":"RENEW","health_state":"HEALTHY","entitlement_breaches":0,"value_status":"STABLE"})
    assert rec is None
