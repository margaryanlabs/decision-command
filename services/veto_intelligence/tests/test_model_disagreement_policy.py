from veto_intelligence.model_disagreement_policy import derive_disagreement_policy_evidence
from veto_intelligence.multimodel_evidence import ModelEvidence
from veto_intelligence.multimodel_pipeline import evaluate_multimodel_pipeline


def _e(provider: str, score: float):
    return ModelEvidence(provider, "v1", "signal", score, 80.0, None, "5m", f"{provider}:1", {})


def test_disagreement_penalty_is_bounded_and_advisory() -> None:
    result = evaluate_multimodel_pipeline([_e("VETO_CORE", 1.0), _e("KRONOS", -1.0)])
    policy = derive_disagreement_policy_evidence(result, maximum_penalty=25.0)
    assert 0.0 <= policy.penalty_score <= 25.0
    assert policy.review_required is True
    assert policy.grants_decision_authority is False
    assert policy.grants_risk_authority is False
    assert policy.grants_execution_authority is False
