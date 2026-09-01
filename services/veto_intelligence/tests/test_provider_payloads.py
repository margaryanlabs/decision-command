from veto_intelligence.provider_payloads import fingpt_response_to_evidence, kronos_response_to_evidence


def test_kronos_payload_parses_and_preserves_diagnostics() -> None:
    row = kronos_response_to_evidence({
        "model_version": "kronos-small",
        "direction_score": 0.5,
        "confidence": 70,
        "uncertainty": 0.25,
        "horizon": "15m",
        "trajectory": [0.1, 0.2],
        "diagnostics": {"directional_agreement": 0.75, "sample_count": 4},
    }, evidence_reference="k:1")
    assert row.provider == "KRONOS"
    assert row.metadata["diagnostics"]["sample_count"] == 4
    assert row.grants_execution_authority if hasattr(row, "grants_execution_authority") else True
    assert row.metadata["grants_execution_authority"] is False


def test_fingpt_payload_parses() -> None:
    row = fingpt_response_to_evidence({
        "model_version": "fingpt-v3.3",
        "event_type": "MACRO",
        "direction_score": -0.4,
        "confidence": 75,
        "magnitude": "MEDIUM",
        "horizon": "1d",
        "novelty": "HIGH",
        "priced_state": "PARTIAL",
        "affected_assets": ["BTC"],
        "rationale": ["rates"],
    }, source_reference="n:1")
    assert row.provider == "FINGPT"
