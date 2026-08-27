from services.veto_intelligence.veto_intelligence.remediation_effectiveness import (
    EffectivenessInputs,
    assess_remediation_effectiveness,
)


def make(**overrides):
    base = dict(
        playbook_id="SLA_BREACH_RECOVERY",
        baseline_health_state="AT_RISK",
        post_health_state="HEALTHY",
        baseline_sla_state="BREACH",
        post_sla_state="HEALTHY",
        baseline_renewal_state="HOLD",
        post_renewal_state="HOLD",
        baseline_positive_net_edge_rate=0.45,
        post_positive_net_edge_rate=0.46,
        hours_since_resolution=168,
    )
    base.update(overrides)
    return EffectivenessInputs(**base)


def test_requires_minimum_post_resolution_evidence():
    result = assess_remediation_effectiveness(make(hours_since_resolution=12))
    assert result.status == "PENDING_EVIDENCE"
    assert result.effectiveness_score is None


def test_two_material_improvements_are_effective():
    result = assess_remediation_effectiveness(make())
    assert result.status == "EFFECTIVE"
    assert "HEALTH" in result.improved_dimensions
    assert "SLA" in result.improved_dimensions
    assert result.effectiveness_score is not None and result.effectiveness_score > 50


def test_one_improvement_is_partial():
    result = assess_remediation_effectiveness(make(
        baseline_health_state="WATCH",
        post_health_state="HEALTHY",
        baseline_sla_state="HEALTHY",
        post_sla_state="HEALTHY",
        baseline_renewal_state="RENEW",
        post_renewal_state="RENEW",
    ))
    assert result.status == "PARTIALLY_EFFECTIVE"


def test_regression_overrides_other_improvements():
    result = assess_remediation_effectiveness(make(
        baseline_renewal_state="RENEW",
        post_renewal_state="CHURN_RISK",
    ))
    assert result.status == "REGRESSED"
    assert "RENEWAL" in result.regressed_dimensions


def test_value_evidence_delta_can_count_as_improvement():
    result = assess_remediation_effectiveness(make(
        baseline_health_state="HEALTHY",
        post_health_state="HEALTHY",
        baseline_sla_state="HEALTHY",
        post_sla_state="HEALTHY",
        baseline_renewal_state="RENEW",
        post_renewal_state="RENEW",
        baseline_positive_net_edge_rate=0.40,
        post_positive_net_edge_rate=0.52,
    ))
    assert result.status == "PARTIALLY_EFFECTIVE"
    assert "VALUE_EVIDENCE" in result.improved_dimensions
