from __future__ import annotations

import asyncio
from dataclasses import replace
from datetime import datetime, timedelta, timezone

from veto_intelligence.decision_memory import (
    build_decision_memory_snapshot,
    resolve_memory_outcome_horizon,
)
from veto_intelligence.historical_memory_publisher import (
    _analogue_payload,
    build_memory_snapshot_from_db,
)
from veto_intelligence.similarity import HistoricalState, find_similar_states


NOW = datetime(2026, 9, 1, 12, 0, tzinfo=timezone.utc)


def _state(
    index: int,
    *,
    state_id: str | None = None,
    observed_at: datetime | None = None,
    outcome_available_at: datetime | None = None,
    outcome_horizon: str = "4h",
) -> HistoricalState:
    observed = observed_at or NOW - timedelta(days=3, minutes=index)
    available = outcome_available_at or observed + timedelta(hours=4)
    return HistoricalState(
        state_id=state_id or f"state-{index:03d}",
        features={"structure": 0.8, "liquidity": -0.2},
        regime_probabilities={"trend": 0.7, "risk_off": 0.3},
        signed_outcome_bps=20.0 + index,
        mfe_bps=45.0 + index,
        mae_bps=12.0 + index / 10,
        period="2026-08-29" if index % 2 == 0 else "2026-08-30",
        observed_at=observed,
        outcome_available_at=available,
        outcome_horizon=outcome_horizon,
        calculation_version="outcome-path-v2",
        lineage_reference=(
            f"decision:state-{index:03d}|outcome:{outcome_horizon}:outcome-path-v2|price:test-{index}"
        ),
    )


def _similarity(history, **kwargs):
    return find_similar_states(
        {"structure": 0.8, "liquidity": -0.2},
        {"trend": 0.7, "risk_off": 0.3},
        history,
        feature_keys=("structure", "liquidity"),
        regime_keys=("trend", "risk_off"),
        as_of=NOW,
        minimum_unique_periods=2,
        **kwargs,
    )


def _memory(result, **changes):
    args = {
        "decision_id": "11111111-1111-1111-1111-111111111111",
        "symbol": "BTC",
        "observed_at": NOW,
        "valid_until": NOW + timedelta(minutes=10),
        "decision": "VETO",
        "direction": "LONG",
        "trade_horizon": "4h",
        "outcome_horizon": "4h",
        "similarity": result,
    }
    args.update(changes)
    return build_decision_memory_snapshot(**args)


class _UserLinkedConnection:
    def __init__(self) -> None:
        self.fetch_calls = 0

    async def fetchrow(self, *_args, **_kwargs):
        return {
            "decision_id": "11111111-1111-1111-1111-111111111111",
            "user_id": "22222222-2222-2222-2222-222222222222",
            "privacy_scope": "VETO_DERIVED",
        }

    async def fetch(self, *_args, **_kwargs):
        self.fetch_calls += 1
        raise AssertionError("user-linked decisions must be rejected before history is queried")


def test_user_linked_decision_is_never_eligible_for_public_memory():
    connection = _UserLinkedConnection()
    snapshot = asyncio.run(
        build_memory_snapshot_from_db(
            connection,
            "11111111-1111-1111-1111-111111111111",
        )
    )
    assert snapshot is None
    assert connection.fetch_calls == 0


def test_duplicate_state_ids_are_quarantined_instead_of_inflating_sample():
    history = [_state(index) for index in range(30)]
    history.extend((_state(90, state_id="duplicate"), _state(91, state_id="duplicate")))
    result = _similarity(history, minimum_sample=31)
    assert result.available is False
    assert result.sample_size == 30
    assert result.suppression_reason == "INSUFFICIENT_SAMPLE"
    assert result.analogues == ()


def test_point_in_time_gate_excludes_outcome_not_available_at_decision_time():
    history = [_state(index) for index in range(30)]
    history.append(
        _state(99, observed_at=NOW - timedelta(hours=2), outcome_available_at=NOW + timedelta(seconds=1))
    )
    result = _similarity(history, minimum_sample=31)
    assert result.available is False
    assert result.sample_size == 30
    assert result.suppression_reason == "INSUFFICIENT_SAMPLE"


def test_ranked_analogues_are_deterministic_and_descriptive_only():
    result = _similarity([_state(index) for index in range(35)], minimum_sample=30, analogue_limit=3)
    assert result.available is True
    assert result.descriptive_only is True
    assert result.sample_size == 35
    assert result.unique_periods == 2
    assert len(result.analogues) == 3
    assert [row.rank for row in result.analogues] == [1, 2, 3]
    assert [row.state_id for row in result.analogues] == ["state-000", "state-001", "state-002"]
    assert all(row.lineage_reference for row in result.analogues)


def test_public_memory_snapshot_requires_lineage_for_enough_displayed_analogues():
    result = _similarity([_state(index) for index in range(35)], minimum_sample=30, analogue_limit=3)
    valid = _memory(result)
    assert valid is not None
    assert valid.semantic_scope == "DESCRIPTIVE_ONLY"
    assert valid.positive_outcome_share == result.positive_rate
    assert len(valid.analogues) == 3
    assert valid.valid_until == NOW + timedelta(minutes=10)
    assert valid.trade_horizon == "4h"
    assert valid.outcome_horizon == "4h"

    broken_analogue = replace(result.analogues[0], lineage_reference=None)
    broken = replace(result, analogues=(broken_analogue, *result.analogues[1:]))
    assert _memory(broken) is None


def test_public_analogue_projection_never_exposes_raw_internal_lineage_or_state_ids():
    result = _similarity([_state(index) for index in range(35)], minimum_sample=30, analogue_limit=3)
    snapshot = _memory(result)
    assert snapshot is not None

    payload = _analogue_payload(snapshot)
    assert len(payload) == 3
    for public_row, internal_row in zip(payload, snapshot.analogues, strict=True):
        assert public_row["state_id"].startswith("analogue:")
        assert public_row["state_id"] != internal_row.state_id
        assert public_row["lineage_reference"].startswith("sha256:")
        assert internal_row.lineage_reference not in public_row["lineage_reference"]
        assert "|price:" not in public_row["lineage_reference"]


def test_trade_horizon_maps_explicitly_to_measured_outcome_horizon():
    assert resolve_memory_outcome_horizon("scalp") == "5m"
    assert resolve_memory_outcome_horizon("swing") == "24h"
    assert resolve_memory_outcome_horizon("4h") == "4h"
    assert resolve_memory_outcome_horizon("unknown") is None

    swing_result = _similarity(
        [_state(index, outcome_horizon="24h") for index in range(35)],
        minimum_sample=30,
        analogue_limit=3,
    )
    assert _memory(swing_result, trade_horizon="swing", outcome_horizon="24h") is not None
    assert _memory(swing_result, trade_horizon="swing", outcome_horizon="4h") is None


def test_memory_cannot_outlive_an_invalid_source_decision_window():
    result = _similarity([_state(index) for index in range(35)], minimum_sample=30, analogue_limit=3)
    assert _memory(result, valid_until=NOW) is None
    assert _memory(result, valid_until=NOW - timedelta(seconds=1)) is None


def test_malformed_outcome_is_quarantined():
    history = [_state(index) for index in range(30)]
    history.append(replace(_state(99), signed_outcome_bps=float("nan")))
    result = _similarity(history, minimum_sample=31)
    assert result.available is False
    assert result.sample_size == 30


def test_insufficient_period_diversity_suppresses_memory():
    history = [replace(_state(index), period="2026-08-30") for index in range(35)]
    result = _similarity(history, minimum_sample=30)
    assert result.available is False
    assert result.sample_size == 35
    assert result.unique_periods == 1
    assert result.suppression_reason == "INSUFFICIENT_PERIOD_DIVERSITY"
