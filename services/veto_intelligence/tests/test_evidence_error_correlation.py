from __future__ import annotations

from dataclasses import replace
from datetime import datetime, timedelta, timezone

import pytest

from veto_intelligence.evidence_error_correlation import (
    PRODUCTION_DECISION_AUTHORITY,
    RESEARCH_STATUS,
    ErrorEvidenceStatus,
    ResolvedForecast,
    estimate_error_independence,
)

NOW = datetime(2026, 10, 8, 12, tzinfo=timezone.utc)


def ledger(*, events: int = 30, shared: bool = False):
    rows = []
    for i in range(events):
        # Deterministic unequal residual variances across all four quadrants.
        err_a = ((i * 17) % 13) - 6
        err_b = err_a if shared else ((i * 11) % 17) - 8
        for model, err in (("model-a", err_a), ("model-b", err_b)):
            rows.append(
                ResolvedForecast(
                    event_id=f"decision-{i:03}",
                    model_id=model, model_version="stable-v1",
                    horizon="1h", forecast_return_bps=float(err),
                    realized_return_bps=0.0,
                    issued_at=NOW - timedelta(hours=2),
                    outcome_available_at=NOW - timedelta(hours=1),
                )
            )
    return rows


def score(rows, **kw):
    return estimate_error_independence(
        rows, model_weights={"model-a": 1.0, "model-b": 1.0},
        horizon="1h", as_of=NOW, **kw,
    )


def test_shared_model_errors_count_close_to_one():
    result = score(ledger(shared=True), shrinkage=0.0)
    assert result.status is ErrorEvidenceStatus.OBSERVED_SHADOW
    assert result.effective_independent_evidence == pytest.approx(1.0)
    assert result.independence_ratio == pytest.approx(0.5)
    assert result.production_decision_authority is False


def test_distinct_errors_exceed_fully_redundant_count():
    independent = score(ledger(shared=False), shrinkage=0.20)
    same = score(ledger(shared=True), shrinkage=0.20)
    assert independent.effective_independent_evidence > same.effective_independent_evidence
    assert independent.sample_size == 30
    assert independent.error_correlation[0][1] == pytest.approx(independent.error_correlation[1][0])


def test_missing_model_events_are_not_pairwise_interpolated():
    rows = [r for r in ledger() if r.event_id != "decision-001" or r.model_id == "model-a"]
    result = score(rows, minimum_overlap=30)
    assert result.status is ErrorEvidenceStatus.INSUFFICIENT_OVERLAP
    assert result.sample_size == 29
    assert result.effective_independent_evidence is None
    assert result.error_correlation is None


def test_future_outcomes_are_ineligible_for_asof_estimation():
    rows = ledger()
    future = NOW + timedelta(seconds=1)
    rows = [
        replace(r, outcome_available_at=future)
        if r.event_id.startswith("decision-00")
        else r
        for r in rows
    ]
    result = score(rows, minimum_overlap=25)
    assert result.status is ErrorEvidenceStatus.INSUFFICIENT_OVERLAP
    assert result.sample_size == 20


def test_version_collision_fails_closed():
    rows = ledger()
    rows[1] = replace(rows[1], model_version="new-model-version")
    with pytest.raises(ValueError, match="mixed model versions"):
        score(rows)


def test_duplicate_model_for_event_is_rejected():
    rows = ledger()
    rows.append(rows[0])
    with pytest.raises(ValueError, match="duplicate"):
        score(rows)


def test_inconsistent_same_event_resolved_outcome_is_rejected():
    rows = ledger()
    rows[1] = replace(rows[1], realized_return_bps=42.0)
    with pytest.raises(ValueError, match="disagree"):
        score(rows)


def test_degenerate_errors_not_reported_as_independence():
    rows = [replace(r, forecast_return_bps=0.0) for r in ledger()]
    result = score(rows)
    assert result.status is ErrorEvidenceStatus.DEGENERATE_ERRORS
    assert result.effective_independent_evidence is None


def test_single_event_horizon_mismatch_is_rejected():
    rows = ledger()
    rows[0] = replace(rows[0], horizon="4h")
    with pytest.raises(ValueError, match="mixed outcome horizons"):
        score(rows)


def test_error_independence_is_only_shadow_research():
    assert RESEARCH_STATUS == "SHADOW"
    assert PRODUCTION_DECISION_AUTHORITY is False


def test_future_model_version_does_not_look_ahead_into_current_ledger():
    rows = ledger()
    rows.append(
        replace(
            rows[0],
            event_id="future-only-event",
            model_version="future-v2",
            issued_at=NOW + timedelta(minutes=2),
            outcome_available_at=NOW + timedelta(hours=2),
        )
    )
    result = score(rows)
    assert result.status is ErrorEvidenceStatus.OBSERVED_SHADOW
    assert result.sample_size == 30
    assert result.model_versions["model-a"] == "stable-v1"
