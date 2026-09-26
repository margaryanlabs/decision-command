import asyncio
from dataclasses import replace
from datetime import datetime, timedelta, timezone

from veto_intelligence.decision_object import Direction
from veto_intelligence.market_decision import (
    MarketDirectionalDecision,
    persist_market_directional_decisions,
)
from veto_intelligence.outcome_core import PricePoint, measure_directional_horizon


NOW = datetime(2026, 9, 1, 12, tzinfo=timezone.utc)


def test_directional_outcome_uses_only_the_path_available_by_horizon():
    outcome = measure_directional_horizon(
        reference_price=100.0,
        direction=Direction.LONG,
        decision_at=NOW,
        horizon="5m",
        duration=timedelta(minutes=5),
        points=[
            PricePoint(NOW, 100.0),
            PricePoint(NOW + timedelta(minutes=4, seconds=59), 102.0),
            # This point establishes coverage, but cannot change the result.
            PricePoint(NOW + timedelta(minutes=5, seconds=1), 90.0),
        ],
    )

    assert outcome is not None
    assert outcome.future_price == 102.0
    assert outcome.signed_return_bps == 200.0
    assert outcome.maximum_favorable_excursion_bps == 200.0
    assert outcome.maximum_adverse_excursion_bps == 0.0
    assert not outcome.stop_hit
    assert not outcome.target_hit
    assert outcome.time_to_stop_seconds is None
    assert outcome.time_to_target_seconds is None
    assert outcome.risk_adjusted_r is None


def test_directional_outcome_refuses_a_path_without_terminal_coverage():
    outcome = measure_directional_horizon(
        reference_price=100.0,
        direction=Direction.SHORT,
        decision_at=NOW,
        horizon="5m",
        duration=timedelta(minutes=5),
        points=[
            PricePoint(NOW, 100.0),
            PricePoint(NOW + timedelta(minutes=4, seconds=59), 99.0),
        ],
    )

    assert outcome is None


def _decision(*, public_decision: str = "WAIT", reference_price: float = 100.0):
    return MarketDirectionalDecision(
        instrument_id="BTC-USDT:perpetual",
        direction="LONG",
        public_decision=public_decision,
        candidate_decision="ENTER_LONG",
        reference_price=reference_price,
        confidence=72.0,
        valid_until=NOW + timedelta(seconds=15),
        model_version="admission-v0.2",
        feature_schema_version="feature-store-v1",
        market_type="perpetual",
        market_state="NORMAL",
        regime="TREND",
        regime_probabilities={"TREND": 0.7},
        market_safety={"verdict": "SAFE"},
        data_quality={"status": "GOOD", "score": 95.0},
        event_risk={},
        execution_analysis={"executionable": False},
        evidence=[],
        counter_evidence=[],
        risks=[],
        expected_value={"required_edge_bps": 2.0, "net_edge_bps": 3.0},
        portfolio_context={"observed": False},
        raw_lineage_references=("venue:bybit",),
        feature_snapshot_reference="BTC:feature",
        source_timestamps={"decision_at": NOW.isoformat()},
    )


def test_market_decision_fingerprint_is_semantic_not_tick_level():
    original = _decision(reference_price=100.0)
    assert original.fingerprint == _decision(reference_price=100.01).fingerprint
    assert original.fingerprint == replace(
        original,
        regime="RANGE",
        market_state="VOLATILITY_EXPANSION",
        market_safety={"verdict": "CAUTION"},
        data_quality={"status": "DEGRADED", "score": 70.0},
        counter_evidence=["DEGRADED_MARKET_DATA"],
    ).fingerprint
    assert original.fingerprint != replace(
        original,
        risks=["LIQUIDITY_UNSAFE"],
    ).fingerprint
    assert _decision(public_decision="WAIT").fingerprint != _decision(
        public_decision="VETO"
    ).fingerprint


class _FakeConnection:
    def __init__(self):
        self.fetch_calls = []
        self.executemany_calls = []

    async def fetch(self, query, *args):
        self.fetch_calls.append((query, args))
        return []

    async def executemany(self, query, args):
        self.executemany_calls.append((query, list(args)))


def test_directional_persistence_batches_database_round_trips():
    connection = _FakeConnection()

    inserted = asyncio.run(
        persist_market_directional_decisions(
            connection,
            [_decision()],
            created_at=NOW,
        )
    )

    assert len(inserted) == 1
    assert len(connection.fetch_calls) == 1
    assert len(connection.executemany_calls) == 2
    assert len(connection.executemany_calls[0][1]) == 1
    assert len(connection.executemany_calls[1][1]) == 8
