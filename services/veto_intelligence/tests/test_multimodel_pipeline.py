from veto_intelligence.adversarial_council import CouncilOpinion, CouncilRole
from veto_intelligence.multimodel_evidence import ModelEvidence
from veto_intelligence.multimodel_pipeline import evaluate_multimodel_pipeline


def _e(provider: str, score: float) -> ModelEvidence:
    return ModelEvidence(
        provider=provider,
        model_version="v1",
        signal_name="signal",
        direction_score=score,
        confidence=80.0,
        uncertainty=None,
        horizon="5m",
        evidence_reference=f"{provider}:1",
        metadata={},
    )


def test_pipeline_requires_review_on_high_disagreement() -> None:
    result = evaluate_multimodel_pipeline([
        _e("VETO_CORE", 0.9),
        _e("KRONOS", -0.9),
    ])
    assert result.review_required is True
    assert "MULTIMODEL_REVIEW_REQUIRED" in result.reason_codes
    assert result.grants_decision_authority is False
    assert result.grants_execution_authority is False


def test_pipeline_requires_review_when_risk_council_blocks() -> None:
    result = evaluate_multimodel_pipeline(
        [_e("VETO_CORE", 0.4), _e("KRONOS", 0.5)],
        council_opinions=[
            CouncilOpinion(CouncilRole.BULL, 0.7, 70.0, False, (), ("e:1",), "agent-v1"),
            CouncilOpinion(CouncilRole.RISK, None, 95.0, True, ("TAIL_RISK",), ("e:2",), "agent-v1"),
        ],
    )
    assert result.review_required is True
    assert "COUNCIL_REVIEW:RISK_BLOCK" in result.reason_codes
    assert result.grants_risk_authority is False
