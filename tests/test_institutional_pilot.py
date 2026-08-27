from services.veto_intelligence.veto_intelligence.institutional_pilot import PilotPolicy, evaluate_pilot_readiness


def test_pilot_policy_never_allows_live_execution():
    policy = PilotPolicy()
    assert policy.mode == "PAPER"
    assert policy.live_execution_allowed is False
    assert policy.raw_evidence_allowed is False


def test_pilot_requires_verified_institutional_evidence():
    result = evaluate_pilot_readiness(
        runtime_state="LIVE",
        passport_trust_state="PILOT_READY",
        due_diligence_state="REVIEWABLE",
        decision_quality_status="QUALIFIED",
    )
    assert result.state == "ACTIVE"
    assert result.reasons == ()


def test_research_model_stays_limited():
    result = evaluate_pilot_readiness(
        runtime_state="LIVE",
        passport_trust_state="RESEARCH",
        due_diligence_state="INCOMPLETE",
        decision_quality_status="INSUFFICIENT",
    )
    assert result.state == "LIMITED"
    assert "model_passport_not_pilot_ready" in result.reasons
    assert "decision_quality_not_qualified" in result.reasons


def test_offline_runtime_stays_limited_even_if_model_is_ready():
    result = evaluate_pilot_readiness(
        runtime_state="OFFLINE",
        passport_trust_state="INSTITUTIONAL_REVIEW_READY",
        due_diligence_state="READY_FOR_DILIGENCE",
        decision_quality_status="QUALIFIED",
    )
    assert result.state == "LIMITED"
    assert result.reasons == ("runtime_not_observable",)
