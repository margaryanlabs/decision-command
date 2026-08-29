from __future__ import annotations

from datetime import datetime, timedelta, timezone

import pytest

from veto_intelligence.decision_evidence_passport import (
    ClosedLoopEvidence,
    DecisionPassportState,
    DecisionRecordEvidence,
    build_decision_evidence_passport,
)

CREATED = datetime(2026, 8, 29, 10, 0, tzinfo=timezone.utc)


def _decision(**overrides) -> DecisionRecordEvidence:
    values = dict(
        decision_id="11111111-1111-1111-1111-111111111111",
        decision_version=1,
        instrument_id="BTC-PERP",
        direction="LONG",
        decision="ENTER",
        confidence=78.0,
        horizon="5m",
        strategy_tag="trend",
        model_version="admission-v0.2",
        calculation_version="decision-v1",
        schema_version="decision-schema-v1",
        feature_snapshot_reference="feature:btc:1000",
        created_at=CREATED,
        expires_at=CREATED + timedelta(minutes=5),
        privacy_scope="VETO_DERIVED",
    )
    values.update(overrides)
    return DecisionRecordEvidence(**values)


def _trace(**overrides) -> ClosedLoopEvidence:
    values = dict(
        trace_id="22222222-2222-2222-2222-222222222222",
        decision_id="11111111-1111-1111-1111-111111111111",
        intelligence_assessment_id="33333333-3333-3333-3333-333333333333",
        allocation_assessment_id="44444444-4444-4444-4444-444444444444",
        execution_plan_id=None,
        execution_outcome_id=None,
        market_outcome_id=None,
        expected_edge_bps=8.0,
        approved_notional_usd=1000.0,
        predicted_execution_cost_bps=None,
        realized_execution_cost_bps=None,
        forward_return_bps=None,
        net_edge_bps=None,
        edge_stage="PREDICTED",
        updated_at=CREATED + timedelta(seconds=20),
    )
    values.update(overrides)
    return ClosedLoopEvidence(**values)


def test_predecision_only_passport_keeps_outcome_separate() -> None:
    passport = build_decision_evidence_passport(_decision())
    assert passport.state is DecisionPassportState.PRE_DECISION_ONLY
    assert passport.predecision_evidence_locked is True
    assert passport.outcome_separated_from_predecision is True
    assert passport.closed_loop_complete is False
    assert passport.trace_id is None


def test_partial_closed_loop_is_not_mislabeled_as_outcome_observed() -> None:
    passport = build_decision_evidence_passport(_decision(), _trace())
    assert passport.state is DecisionPassportState.PARTIAL_CLOSED_LOOP
    assert passport.closed_loop_complete is False
    assert passport.trace_id is not None


def test_complete_market_outcome_becomes_outcome_observed() -> None:
    trace = _trace(
        execution_plan_id="55555555-5555-5555-5555-555555555555",
        execution_outcome_id="66666666-6666-6666-6666-666666666666",
        market_outcome_id="77777777-7777-7777-7777-777777777777",
        predicted_execution_cost_bps=2.0,
        realized_execution_cost_bps=2.5,
        forward_return_bps=11.0,
        net_edge_bps=8.5,
        edge_stage="REALIZED",
        updated_at=CREATED + timedelta(minutes=6),
    )
    passport = build_decision_evidence_passport(_decision(), trace)
    assert passport.state is DecisionPassportState.OUTCOME_OBSERVED
    assert passport.closed_loop_complete is True
    assert passport.market_outcome_id == trace.market_outcome_id


def test_same_evidence_has_deterministic_passport_key() -> None:
    left = build_decision_evidence_passport(_decision(), _trace())
    right = build_decision_evidence_passport(_decision(), _trace())
    assert left.passport_key == right.passport_key


def test_later_outcome_creates_new_passport_key_not_rewrite() -> None:
    before = build_decision_evidence_passport(_decision(), _trace())
    after = build_decision_evidence_passport(
        _decision(),
        _trace(
            market_outcome_id="77777777-7777-7777-7777-777777777777",
            forward_return_bps=-5.0,
            net_edge_bps=-7.0,
            edge_stage="REALIZED",
            updated_at=CREATED + timedelta(minutes=6),
        ),
    )
    assert before.passport_key != after.passport_key
    assert before.state is DecisionPassportState.PARTIAL_CLOSED_LOOP
    assert after.state is DecisionPassportState.OUTCOME_OBSERVED


def test_closed_loop_must_belong_to_same_decision() -> None:
    with pytest.raises(ValueError, match="does not match"):
        build_decision_evidence_passport(
            _decision(),
            _trace(decision_id="99999999-9999-9999-9999-999999999999"),
        )


def test_closed_loop_cannot_predate_decision() -> None:
    with pytest.raises(ValueError, match="predates"):
        build_decision_evidence_passport(
            _decision(),
            _trace(updated_at=CREATED - timedelta(seconds=1)),
        )


def test_invalid_confidence_is_rejected() -> None:
    with pytest.raises(ValueError, match="confidence"):
        build_decision_evidence_passport(_decision(confidence=101.0))


def test_invalid_expiration_is_rejected() -> None:
    with pytest.raises(ValueError, match="expires_at"):
        build_decision_evidence_passport(_decision(expires_at=CREATED))


def test_passport_never_grants_authority_or_claims_profitability() -> None:
    passport = build_decision_evidence_passport(
        _decision(),
        _trace(
            market_outcome_id="77777777-7777-7777-7777-777777777777",
            forward_return_bps=100.0,
            net_edge_bps=98.0,
            updated_at=CREATED + timedelta(minutes=6),
        ),
    )
    assert passport.grants_execution_authority is False
    assert passport.grants_model_promotion_authority is False
    assert passport.proves_profitability is False
