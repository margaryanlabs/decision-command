from datetime import datetime, timedelta, timezone

from veto_intelligence.market_decision import MarketDirectionalDecision
from veto_intelligence.outcome_worker import market_measurement_direction
from veto_intelligence.decision_object import Direction


def _decision(hypotheses):
    now=datetime.now(timezone.utc)
    return MarketDirectionalDecision(
        instrument_id="BTC",
        direction="NEUTRAL",
        public_decision="WAIT",
        candidate_decision="WAIT",
        reference_price=100.0,
        confidence=50.0,
        valid_until=now+timedelta(seconds=15),
        model_version="admission-v0.2",
        feature_schema_version="feature-store-v1",
        market_type="perpetual",
        market_state="WATCH",
        regime="RANGE",
        regime_probabilities={},
        market_safety={},
        data_quality={"score":100.0},
        event_risk={},
        execution_analysis={},
        evidence=[],
        counter_evidence=[],
        risks=[],
        expected_value={"net_edge_bps":0.0},
        portfolio_context={},
        raw_lineage_references=(),
        feature_snapshot_reference="test",
        source_timestamps={},
        directional_hypotheses=hypotheses,
    )


def test_neutral_market_decision_uses_a_long_reference_only_for_measurement():
    assert market_measurement_direction("NEUTRAL") is Direction.LONG


def test_directional_hypotheses_are_part_of_the_immutable_fingerprint():
    long_only=_decision(({"direction":"LONG","public_decision":"WAIT"},))
    both=_decision((
        {"direction":"LONG","public_decision":"WAIT"},
        {"direction":"SHORT","public_decision":"WAIT"},
    ))

    assert long_only.fingerprint != both.fingerprint
