from services.veto_intelligence.veto_intelligence.model_passport import build_model_passport


def test_small_sample_stays_research():
    p = build_model_passport(
        model_version="x",
        quality_status="OBSERVED",
        quality_score=90.0,
        verified_decisions=20,
        component_scores={"coverage": 95.0, "execution": 92.0},
        regimes_observed=4,
        data_dependencies=("binance",),
    )
    assert p.trust_state == "RESEARCH"
    assert p.proof_status == "INSUFFICIENT_SAMPLE"


def test_weak_component_caps_at_pilot_ready():
    p = build_model_passport(
        model_version="x",
        quality_status="OBSERVED",
        quality_score=78.0,
        verified_decisions=500,
        component_scores={"coverage": 91.0, "execution": 65.0, "calibration": 82.0},
        regimes_observed=5,
        data_dependencies=("binance", "okx"),
    )
    assert p.trust_state == "PILOT_READY"
    assert any("execution" in x for x in p.known_weaknesses)


def test_clean_verified_track_record_is_review_ready():
    p = build_model_passport(
        model_version="x",
        quality_status="OBSERVED",
        quality_score=84.0,
        verified_decisions=1200,
        component_scores={"coverage": 92.0, "execution": 88.0, "calibration": 81.0, "regime": 79.0},
        regimes_observed=5,
        data_dependencies=("binance", "okx", "deribit"),
        shadow_challengers=("candidate-v2",),
    )
    assert p.trust_state == "INSTITUTIONAL_REVIEW_READY"
    assert p.proof_status == "VERIFIED_TRACK_RECORD"
