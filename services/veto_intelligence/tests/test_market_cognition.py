from __future__ import annotations

import pytest

from veto_intelligence.market_cognition import (
    PRODUCTION_DECISION_AUTHORITY,
    RESEARCH_STATUS,
    ImpactPoint,
    ShadowAdmissionState,
    coherence_break,
    effective_independent_evidence,
    liquidity_fragility,
    no_trade_assessment,
    structural_tension,
    uncertainty_budget,
)


def test_research_boundary_has_no_production_authority() -> None:
    assert RESEARCH_STATUS == "SHADOW"
    assert PRODUCTION_DECISION_AUTHORITY is False


def test_structural_tension_increases_for_out_of_sample_state() -> None:
    history = [
        {"liquidity": 0.95, "leverage": 0.10},
        {"liquidity": 1.02, "leverage": 0.14},
        {"liquidity": 0.98, "leverage": 0.08},
        {"liquidity": 1.04, "leverage": 0.13},
    ]
    ordinary = structural_tension({"liquidity": 1.00, "leverage": 0.11}, history)
    dislocated = structural_tension({"liquidity": 0.30, "leverage": 1.10}, history)

    assert dislocated.normalized_distance > ordinary.normalized_distance
    assert dislocated.tension_index > ordinary.tension_index
    assert 0 <= dislocated.tension_index < 1


def test_structural_tension_rejects_missing_features() -> None:
    with pytest.raises(ValueError, match="missing features"):
        structural_tension(
            {"liquidity": 1.0, "leverage": 0.1},
            [{"liquidity": 1.0}],
        )


def test_coherence_break_penalizes_joint_contradiction() -> None:
    covariance = [[1.0, 0.25], [0.25, 1.0]]
    coherent = coherence_break(
        {"spot": 0.1, "derivatives": 0.1},
        {"spot": 0.0, "derivatives": 0.0},
        covariance,
    )
    contradictory = coherence_break(
        {"spot": 2.0, "derivatives": -2.0},
        {"spot": 0.0, "derivatives": 0.0},
        covariance,
    )

    assert contradictory.contradiction_index > coherent.contradiction_index
    assert sum(contradictory.signed_contributions.values()) == pytest.approx(1.0)


def test_effective_evidence_counts_correlated_models_once() -> None:
    weights = [1.0, 1.0, 1.0]
    independent = effective_independent_evidence(
        weights,
        [[1.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, 0.0, 1.0]],
    )
    redundant = effective_independent_evidence(
        weights,
        [[1.0, 1.0, 1.0], [1.0, 1.0, 1.0], [1.0, 1.0, 1.0]],
    )

    assert independent.effective_independent_evidence == pytest.approx(3.0)
    assert redundant.effective_independent_evidence == pytest.approx(1.0)
    assert redundant.independence_ratio < independent.independence_ratio


def test_liquidity_fragility_detects_convex_impact_curve() -> None:
    linear = liquidity_fragility(
        [ImpactPoint(100, 1), ImpactPoint(200, 2), ImpactPoint(300, 3)]
    )
    cliff = liquidity_fragility(
        [ImpactPoint(100, 1), ImpactPoint(200, 3), ImpactPoint(300, 15, 0.7)]
    )

    assert linear.positive_curvature_bps == pytest.approx(0.0)
    assert cliff.positive_curvature_bps > linear.positive_curvature_bps
    assert cliff.fragility_index > linear.fragility_index
    assert cliff.executable_fraction < 1.0


def test_uncertainty_budget_is_not_a_sum_of_probabilities() -> None:
    result = uncertainty_budget(
        {"data": 0.4, "epistemic": 0.5},
        dependence=[[1.0, 0.5], [0.5, 1.0]],
    )

    assert 0 < result.burden_index < 1
    assert result.burden_index != pytest.approx(0.9)
    assert sum(result.component_contributions.values()) == pytest.approx(1.0)


def test_no_trade_fails_closed_for_stale_data_and_unobserved_cost() -> None:
    result = no_trade_assessment(
        data_quality=0.95,
        evidence_age_seconds=31,
        maximum_age_seconds=30,
        expected_edge_bps=12,
        execution_cost_bps=None,
        model_health=0.95,
        ood_index=0.10,
        regime_transition_index=0.20,
        disagreement_index=0.20,
        liquidity_fragility_index=0.20,
        event_risk_index=0.10,
        portfolio_concentration_index=0.20,
    )

    assert result.state is ShadowAdmissionState.NO_TRADE
    assert "STALE_EVIDENCE" in result.hard_reasons
    assert "UNOBSERVED_NET_EDGE" in result.hard_reasons
    assert result.production_decision_authority is False


def test_no_trade_rejects_edge_that_does_not_clear_cost() -> None:
    result = no_trade_assessment(
        data_quality=0.95,
        evidence_age_seconds=2,
        maximum_age_seconds=30,
        expected_edge_bps=8,
        execution_cost_bps=7,
        model_health=0.95,
        ood_index=0.10,
        regime_transition_index=0.20,
        disagreement_index=0.20,
        liquidity_fragility_index=0.20,
        event_risk_index=0.10,
        portfolio_concentration_index=0.20,
        cost_buffer_bps=2,
    )

    assert result.state is ShadowAdmissionState.NO_TRADE
    assert "EDGE_DOES_NOT_CLEAR_EXECUTION_COST" in result.hard_reasons


def test_no_trade_allows_only_shadow_when_evidence_is_healthy() -> None:
    result = no_trade_assessment(
        data_quality=0.98,
        evidence_age_seconds=1,
        maximum_age_seconds=30,
        expected_edge_bps=25,
        execution_cost_bps=4,
        model_health=0.97,
        ood_index=0.05,
        regime_transition_index=0.10,
        disagreement_index=0.10,
        liquidity_fragility_index=0.10,
        event_risk_index=0.05,
        portfolio_concentration_index=0.10,
    )

    assert result.state is ShadowAdmissionState.ELIGIBLE_FOR_SHADOW
    assert result.hard_reasons == ()
    assert result.production_decision_authority is False


def test_invalid_three_factor_correlation_is_rejected_despite_pairwise_bounds() -> None:
    # All diagonal terms are one and each off-diagonal term is in [-1,1],
    # but the full covariance is indefinite. Previously a few fixed probes
    # could miss this impossible dependence structure.
    impossible = [
        [1.0, 0.9, 0.9],
        [0.9, 1.0, -0.9],
        [0.9, -0.9, 1.0],
    ]
    with pytest.raises(ValueError, match="positive semidefinite"):
        effective_independent_evidence([1.0, 1.0, 1.0], impossible)


def test_indefinite_covariance_cannot_be_used_for_coherence_break() -> None:
    impossible = [
        [1.0, 0.9, 0.9],
        [0.9, 1.0, -0.9],
        [0.9, -0.9, 1.0],
    ]
    observed = {"spot": 1.0, "perp": 0.0, "options": -1.0}
    expected = {"spot": 0.0, "perp": 0.0, "options": 0.0}
    with pytest.raises(ValueError, match="positive semidefinite"):
        coherence_break(observed, expected, impossible)
