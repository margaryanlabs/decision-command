from __future__ import annotations

from datetime import datetime, timedelta, timezone

import pytest

from veto_intelligence.decision_thesis_guard import (
    DecisionThesisDefinition,
    ThesisConditionDefinition,
    ThesisConditionObservation,
    ThesisConditionSeverity,
    ThesisGuardState,
    evaluate_decision_thesis,
)

NOW = datetime(2026, 8, 29, 12, 0, tzinfo=timezone.utc)


def _thesis() -> DecisionThesisDefinition:
    return DecisionThesisDefinition(
        decision_id="11111111-1111-1111-1111-111111111111",
        thesis_version=1,
        conditions=(
            ThesisConditionDefinition(
                "regime_support",
                "Primary regime remains supportive.",
                ThesisConditionSeverity.EXIT,
            ),
            ThesisConditionDefinition(
                "liquidity_ok",
                "Liquidity remains inside the approved risk envelope.",
                ThesisConditionSeverity.REDUCE,
            ),
        ),
    )


def _obs(condition_id: str, holds: bool | None, *, age_seconds: int = 0) -> ThesisConditionObservation:
    return ThesisConditionObservation(
        condition_id=condition_id,
        holds=holds,
        observed_at=NOW - timedelta(seconds=age_seconds),
        evidence_reference=f"evidence:{condition_id}",
    )


def test_all_fresh_conditions_hold() -> None:
    result = evaluate_decision_thesis(
        _thesis(),
        (_obs("regime_support", True), _obs("liquidity_ok", True)),
        now=NOW,
    )
    assert result.state is ThesisGuardState.HOLD
    assert result.missing_condition_ids == ()
    assert result.stale_condition_ids == ()
    assert result.invalidated_condition_ids == ()


def test_reduce_condition_requests_review_only() -> None:
    result = evaluate_decision_thesis(
        _thesis(),
        (_obs("regime_support", True), _obs("liquidity_ok", False)),
        now=NOW,
    )
    assert result.state is ThesisGuardState.REVIEW_REDUCE
    assert result.invalidated_condition_ids == ("liquidity_ok",)
    assert "THESIS_REDUCE_CONDITION_INVALIDATED:liquidity_ok" in result.reason_codes
    assert result.grants_position_mutation_authority is False
    assert result.grants_execution_authority is False


def test_exit_condition_has_priority_over_reduce_review() -> None:
    result = evaluate_decision_thesis(
        _thesis(),
        (_obs("regime_support", False), _obs("liquidity_ok", False)),
        now=NOW,
    )
    assert result.state is ThesisGuardState.REVIEW_EXIT
    assert set(result.invalidated_condition_ids) == {"regime_support", "liquidity_ok"}
    assert result.grants_position_mutation_authority is False


def test_missing_condition_is_fail_closed_data_gap() -> None:
    result = evaluate_decision_thesis(
        _thesis(),
        (_obs("regime_support", True),),
        now=NOW,
    )
    assert result.state is ThesisGuardState.DATA_GAP
    assert result.missing_condition_ids == ("liquidity_ok",)


def test_none_observation_is_data_gap() -> None:
    result = evaluate_decision_thesis(
        _thesis(),
        (_obs("regime_support", True), _obs("liquidity_ok", None)),
        now=NOW,
    )
    assert result.state is ThesisGuardState.DATA_GAP
    assert result.missing_condition_ids == ("liquidity_ok",)


def test_stale_observation_is_data_gap() -> None:
    result = evaluate_decision_thesis(
        _thesis(),
        (_obs("regime_support", True), _obs("liquidity_ok", True, age_seconds=301)),
        now=NOW,
        maximum_age_seconds=300,
    )
    assert result.state is ThesisGuardState.DATA_GAP
    assert result.stale_condition_ids == ("liquidity_ok",)


def test_exit_invalidation_wins_even_if_another_condition_is_missing() -> None:
    result = evaluate_decision_thesis(
        _thesis(),
        (_obs("regime_support", False),),
        now=NOW,
    )
    assert result.state is ThesisGuardState.REVIEW_EXIT
    assert result.missing_condition_ids == ("liquidity_ok",)


def test_assessment_key_is_deterministic_for_same_evidence() -> None:
    observations = (_obs("regime_support", True), _obs("liquidity_ok", True))
    left = evaluate_decision_thesis(_thesis(), observations, now=NOW)
    right = evaluate_decision_thesis(_thesis(), observations, now=NOW)
    assert left.assessment_key == right.assessment_key


def test_assessment_key_changes_when_evidence_changes() -> None:
    left = evaluate_decision_thesis(
        _thesis(),
        (_obs("regime_support", True), _obs("liquidity_ok", True)),
        now=NOW,
    )
    right = evaluate_decision_thesis(
        _thesis(),
        (_obs("regime_support", True), _obs("liquidity_ok", False)),
        now=NOW,
    )
    assert left.assessment_key != right.assessment_key


def test_unknown_observation_is_rejected() -> None:
    with pytest.raises(ValueError, match="unknown conditions"):
        evaluate_decision_thesis(
            _thesis(),
            (
                _obs("regime_support", True),
                _obs("liquidity_ok", True),
                _obs("invented_condition", True),
            ),
            now=NOW,
        )


def test_duplicate_observation_is_rejected() -> None:
    with pytest.raises(ValueError, match="duplicate observation"):
        evaluate_decision_thesis(
            _thesis(),
            (_obs("regime_support", True), _obs("regime_support", True)),
            now=NOW,
        )


def test_invalid_thesis_definition_is_rejected() -> None:
    with pytest.raises(ValueError, match="at least one condition"):
        evaluate_decision_thesis(
            DecisionThesisDefinition("decision", 1, ()),
            (),
            now=NOW,
        )


def test_non_positive_freshness_window_is_rejected() -> None:
    with pytest.raises(ValueError, match="maximum_age_seconds"):
        evaluate_decision_thesis(_thesis(), (), now=NOW, maximum_age_seconds=0)
