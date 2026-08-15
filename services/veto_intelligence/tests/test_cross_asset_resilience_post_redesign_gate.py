from decimal import Decimal

from veto_intelligence.cross_asset_resilience_comparative_proof import ComparativeResilienceProof
from veto_intelligence.cross_asset_resilience_post_redesign_gate import post_redesign_architecture_gate
from veto_intelligence.cross_asset_resilience_risk_migration import RiskMigrationAssessment


def proof(state="PASS"):
    return ComparativeResilienceProof(state, ("a",), (), Decimal("0.2"), Decimal("0.2"), Decimal("0.2"), Decimal("0.2"), False, "x")


def migration(state="IMPROVED"):
    return RiskMigrationAssessment(state, Decimal("0.4"), Decimal("0.3"), "a", "b", Decimal("0.4"), "x")


def test_pass_plus_no_migration_only_allows_revalidation_without_capital():
    d = post_redesign_architecture_gate(proof(), migration(), upstream_cap=Decimal("0.5"))
    assert d.action == "READY_FOR_REVALIDATION"
    assert d.size_multiplier == 0


def test_hidden_migration_blocks_even_with_passed_proof():
    d = post_redesign_architecture_gate(proof(), migration("MIGRATED"), upstream_cap=Decimal("0.5"))
    assert d.action == "BLOCK"
    assert d.size_multiplier == 0


def test_watch_remains_tiny_research_only():
    d = post_redesign_architecture_gate(proof("WATCH"), migration("STABLE"), upstream_cap=Decimal("0.5"))
    assert d.action == "RESEARCH_ONLY"
    assert d.size_multiplier == Decimal("0.01")


def test_insufficient_migration_blocks():
    assert post_redesign_architecture_gate(proof(), migration("INSUFFICIENT"), upstream_cap=Decimal("0.5")).action == "BLOCK"


def test_failed_comparative_proof_blocks():
    assert post_redesign_architecture_gate(proof("FAIL"), migration(), upstream_cap=Decimal("0.5")).action == "BLOCK"
