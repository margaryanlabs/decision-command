from services.veto_intelligence.veto_intelligence.sla_observability import SlaObserved, SlaTargets, assess_sla


def targets():
    return SlaTargets(99.9,750,30,60)


def test_healthy_when_all_observed_metrics_pass():
    result=assess_sla(targets(),SlaObserved(99.99,500,12,30,0))
    assert result.state=="HEALTHY"
    assert result.service_credit_eligible is False
    assert result.renewal_risk=="LOW"


def test_missing_evidence_is_at_risk_not_pass():
    result=assess_sla(targets(),SlaObserved(99.99,None,12,None,0))
    assert result.state=="AT_RISK"
    assert any("missing" in warning.lower() for warning in result.warnings)


def test_material_availability_miss_is_breach():
    result=assess_sla(targets(),SlaObserved(98.0,500,12,30,0))
    assert result.state=="BREACH"
    assert result.service_credit_eligible is True
    assert "availability" in result.breached_metrics


def test_entitlement_breaches_raise_renewal_risk_without_fabricating_sla_credit():
    result=assess_sla(targets(),SlaObserved(99.99,500,12,30,1))
    assert result.state=="AT_RISK"
    assert result.service_credit_eligible is False
    assert result.renewal_risk=="MEDIUM"
