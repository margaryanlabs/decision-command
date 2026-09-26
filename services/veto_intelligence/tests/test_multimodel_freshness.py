from veto_intelligence.multimodel_evidence import (
    EvidenceState,
    ModelEvidence,
    assess_multimodel_disagreement,
    freshness_weight,
)


def _evidence(provider: str, direction: float, *, state: str | None = None, weight: float = 1.0):
    return ModelEvidence(
        provider=provider,
        model_version="test-v1",
        signal_name="test_signal",
        direction_score=direction,
        confidence=80.0,
        uncertainty=0.1,
        horizon="5m",
        evidence_reference=f"test:{provider}",
        metadata={},
        freshness_state=state,
        freshness_weight=weight,
    )


def test_freshness_weight_has_a_bounded_aging_decay():
    assert freshness_weight(age_seconds=0, ttl_seconds=120) == 1.0
    assert freshness_weight(age_seconds=60, ttl_seconds=120) == 1.0
    assert freshness_weight(age_seconds=90, ttl_seconds=120) == 0.625
    assert freshness_weight(age_seconds=120, ttl_seconds=120) == 0.25


def test_stale_evidence_is_visible_but_excluded_from_consensus():
    assessment = assess_multimodel_disagreement(
        (
            _evidence("VETO_CORE", 0.8, state="LIVE"),
            _evidence("FINGPT", -0.9, state="EXPIRED", weight=0.0),
        )
    )

    assert assessment.state is EvidenceState.INSUFFICIENT
    assert assessment.active_providers == ("VETO_CORE",)
    assert assessment.consensus_direction == 0.8
    assert "STALE_EVIDENCE_EXCLUDED" in assessment.reason_codes


def test_aging_evidence_is_downweighted_without_being_hidden():
    assessment = assess_multimodel_disagreement(
        (
            _evidence("VETO_CORE", 1.0, state="LIVE"),
            _evidence("FINGPT", -1.0, state="AGING", weight=0.25),
        )
    )

    assert assessment.state is EvidenceState.READY
    assert assessment.consensus_direction == 0.6
    assert assessment.disagreement_score == 64.0
