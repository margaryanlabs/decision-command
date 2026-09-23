from __future__ import annotations

import pytest

from veto_intelligence.adversarial_council import (
    CouncilOpinion,
    CouncilRole,
    CouncilState,
    assess_adversarial_council,
)
from veto_intelligence.kronos_provider import KronosForecast, normalize_kronos_forecast
from veto_intelligence.multimodel_evidence import (
    EvidenceState,
    ModelEvidence,
    assess_multimodel_disagreement,
)
from veto_intelligence.narrative_provider import (
    FinancialNarrativeAssessment,
    normalize_financial_narrative,
)
from veto_intelligence.shadow_model_lab import (
    ShadowCandidateSpec,
    ShadowCandidateState,
    assess_shadow_candidate,
)


def _core(direction: float = 0.6) -> ModelEvidence:
    return ModelEvidence(
        provider="VETO_CORE",
        model_version="admission-v0.2",
        signal_name="trade_admission",
        direction_score=direction,
        confidence=80.0,
        uncertainty=None,
        horizon="5m",
        evidence_reference="decision:1",
        metadata={},
    )


def test_kronos_is_normalized_without_authority() -> None:
    row = normalize_kronos_forecast(
        KronosForecast(
            direction_score=0.7,
            confidence=72.0,
            uncertainty=0.2,
            horizon="15m",
            trajectory=(0.1, 0.2, 0.3),
            model_version="kronos-small",
        ),
        evidence_reference="kronos:btc:1",
    )
    assert row.provider == "KRONOS"
    assert row.metadata["grants_execution_authority"] is False


def test_narrative_preserves_event_semantics() -> None:
    row = normalize_financial_narrative(
        FinancialNarrativeAssessment(
            provider_model="fingpt-v3.3",
            event_type="MONETARY_POLICY",
            direction_score=-0.6,
            confidence=78.0,
            magnitude="HIGH",
            horizon="1d-2w",
            novelty="HIGH",
            priced_state="UNCERTAIN",
            affected_assets=("BTC", "ETH", "NDX"),
            source_reference="news:fed:1",
            rationale=("restrictive policy",),
        )
    )
    assert row.provider == "FINGPT"
    assert row.metadata["event_type"] == "MONETARY_POLICY"
    assert row.metadata["affected_assets"] == ["BTC", "ETH", "NDX"]


def test_high_cross_model_disagreement_is_explicit() -> None:
    kronos = ModelEvidence(
        provider="KRONOS",
        model_version="kronos-small",
        signal_name="market_sequence_forecast",
        direction_score=0.9,
        confidence=80.0,
        uncertainty=0.1,
        horizon="5m",
        evidence_reference="kronos:1",
        metadata={},
    )
    narrative = ModelEvidence(
        provider="FINGPT",
        model_version="fingpt-v3.3",
        signal_name="financial_narrative",
        direction_score=-0.9,
        confidence=80.0,
        uncertainty=None,
        horizon="5m",
        evidence_reference="news:1",
        metadata={},
    )
    result = assess_multimodel_disagreement([_core(0.8), kronos, narrative])
    assert result.state is EvidenceState.READY
    assert result.disagreement_score >= 50.0
    assert "HIGH_CROSS_MODEL_DISAGREEMENT" in result.reason_codes
    assert result.grants_decision_authority is False
    assert result.grants_execution_authority is False


def test_missing_required_provider_degrades_evidence() -> None:
    result = assess_multimodel_disagreement(
        [ModelEvidence("KRONOS", "k", "forecast", 0.5, 70.0, 0.2, "5m", "k:1", {})],
        required_providers=("VETO_CORE", "KRONOS"),
    )
    assert result.state is EvidenceState.INSUFFICIENT
    assert "VETO_CORE" in result.missing_providers


def test_low_confidence_required_provider_is_observed_not_missing() -> None:
    low_core = ModelEvidence(
        "VETO_CORE",
        "admission-v0.2",
        "trade_admission",
        -0.4,
        12.0,
        None,
        "5m",
        "decision:low",
        {},
    )
    low_kronos = ModelEvidence(
        "KRONOS",
        "k",
        "forecast",
        -0.2,
        30.0,
        0.7,
        "5m",
        "k:low",
        {},
    )
    result = assess_multimodel_disagreement(
        [low_core, low_kronos],
        required_providers=("VETO_CORE", "KRONOS"),
    )
    assert result.state is EvidenceState.INSUFFICIENT
    assert result.missing_providers == ()
    assert "REQUIRED_PROVIDER_LOW_CONFIDENCE" in result.reason_codes
    assert "REQUIRED_PROVIDER_MISSING" not in result.reason_codes


def test_council_split_is_advisory_only() -> None:
    result = assess_adversarial_council(
        [
            CouncilOpinion(CouncilRole.BULL, 0.9, 80.0, False, ("BULL_CASE",), ("e:1",), "agent-v1"),
            CouncilOpinion(CouncilRole.BEAR, -0.8, 80.0, False, ("BEAR_CASE",), ("e:2",), "agent-v1"),
            CouncilOpinion(CouncilRole.RISK, None, 90.0, False, (), ("e:3",), "agent-v1"),
        ]
    )
    assert result.state is CouncilState.SPLIT
    assert result.grants_decision_authority is False
    assert result.grants_risk_authority is False
    assert result.grants_execution_authority is False


def test_risk_agent_can_recommend_block_but_not_execute_it() -> None:
    result = assess_adversarial_council(
        [
            CouncilOpinion(CouncilRole.BULL, 0.4, 60.0, False, (), ("e:1",), "agent-v1"),
            CouncilOpinion(CouncilRole.RISK, None, 95.0, True, ("LIQUIDITY_STRESS",), ("e:2",), "agent-v1"),
        ]
    )
    assert result.state is CouncilState.RISK_BLOCK
    assert result.blocking_roles == ("RISK",)
    assert result.grants_execution_authority is False


def test_shadow_candidate_never_promotes_itself() -> None:
    spec = ShadowCandidateSpec(
        candidate_id="kronos-rl-challenger-v1",
        base_model_version="admission-v0.2",
        provider_stack=("KRONOS", "FINRL_POLICY"),
        factor_overrides={"microstructure": 1.05},
        policy_class="FINRL_SHADOW_POLICY",
        minimum_closed_loop_sample=500,
    )
    result = assess_shadow_candidate(
        spec,
        observed_closed_loop_sample=700,
        available_providers=("KRONOS", "FINRL_POLICY"),
    )
    assert result.state is ShadowCandidateState.EVALUATION_READY
    assert result.grants_model_promotion_authority is False
    assert result.grants_weight_mutation_authority is False
    assert result.grants_execution_authority is False


def test_duplicate_provider_evidence_is_rejected() -> None:
    with pytest.raises(ValueError, match="one evidence row per provider"):
        assess_multimodel_disagreement([_core(), _core()])
