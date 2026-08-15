from datetime import datetime, timedelta, timezone
from decimal import Decimal

from veto_intelligence.cross_asset_resilience_proof_aging import (
    ArchitectureSnapshot,
    ResilienceProofRecord,
    assess_resilience_proof_aging,
    continuous_validation_gate,
)


def snap(**overrides):
    base = dict(
        snapshot_id="s1",
        provider_topology_hash="p1",
        strategy_universe_hash="u1",
        dependency_graph_hash="d1",
        context_schema_hash="c1",
        total_risk_weight=Decimal("100"),
        captured_at=datetime(2026, 8, 15, tzinfo=timezone.utc),
    )
    base.update(overrides)
    return ArchitectureSnapshot(**base)


def proof(base=None):
    return ResilienceProofRecord(
        proof_id="proof-1",
        architecture_snapshot=base or snap(),
        proved_at=datetime(2026, 8, 15, tzinfo=timezone.utc),
        required_refresh_hours=24,
        max_risk_weight_growth=Decimal("0.15"),
    )


def test_fresh_proof_keeps_upstream_cap():
    a = assess_resilience_proof_aging(proof(), snap(), now=datetime(2026, 8, 15, 6, tzinfo=timezone.utc))
    assert a.state == "FRESH"
    g = continuous_validation_gate([a], Decimal("0.08"))
    assert g.action == "KEEP"
    assert g.size_multiplier == Decimal("0.08")


def test_provider_change_invalidates_immediately():
    a = assess_resilience_proof_aging(proof(), snap(provider_topology_hash="p2"), now=datetime(2026, 8, 15, 1, tzinfo=timezone.utc))
    assert a.state == "INVALIDATED"
    assert a.max_size_multiplier == 0


def test_strategy_universe_change_invalidates():
    a = assess_resilience_proof_aging(proof(), snap(strategy_universe_hash="u2"), now=datetime(2026, 8, 15, 1, tzinfo=timezone.utc))
    assert a.state == "INVALIDATED"


def test_dependency_graph_change_invalidates():
    a = assess_resilience_proof_aging(proof(), snap(dependency_graph_hash="d2"), now=datetime(2026, 8, 15, 1, tzinfo=timezone.utc))
    assert a.state == "INVALIDATED"


def test_risk_weight_growth_beyond_proved_envelope_invalidates():
    a = assess_resilience_proof_aging(proof(), snap(total_risk_weight=Decimal("120")), now=datetime(2026, 8, 15, 1, tzinfo=timezone.utc))
    assert a.state == "INVALIDATED"
    assert a.risk_weight_growth == Decimal("0.2")


def test_context_drift_invalidates_even_without_topology_change():
    a = assess_resilience_proof_aging(proof(), snap(), now=datetime(2026, 8, 15, 1, tzinfo=timezone.utc), context_drifted=True)
    assert a.state == "INVALIDATED"


def test_aging_proof_reduces_but_never_increases_upstream():
    a = assess_resilience_proof_aging(proof(), snap(), now=datetime(2026, 8, 15, 20, tzinfo=timezone.utc))
    assert a.state == "AGING"
    g = continuous_validation_gate([a], Decimal("0.10"))
    assert g.action == "REDUCE"
    assert g.size_multiplier == Decimal("0.10")


def test_stale_proof_requires_restress_and_zero_capital():
    a = assess_resilience_proof_aging(proof(), snap(), now=datetime(2026, 8, 16, 1, tzinfo=timezone.utc))
    assert a.state == "STALE"
    g = continuous_validation_gate([a], Decimal("0.10"))
    assert g.action == "RESTRESS"
    assert g.size_multiplier == 0


def test_missing_assessment_blocks():
    g = continuous_validation_gate([], Decimal("0.10"))
    assert g.action == "BLOCK"
    assert g.size_multiplier == 0
