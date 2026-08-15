from decimal import Decimal

from veto_intelligence.cross_asset_knowledge_stress_gate import apply_knowledge_stress_gate
from veto_intelligence.cross_asset_knowledge_stress_testing import KnowledgeStressAssessment


def _a(verdict: str) -> KnowledgeStressAssessment:
    return KnowledgeStressAssessment("x", verdict, (), (), (), Decimal("0"), Decimal("0"), Decimal("0"), "x")


def test_systemic_failure_blocks():
    out = apply_knowledge_stress_gate(_a("SYSTEMIC_FAILURE"), Decimal("0.5"))
    assert out.action == "NO_TRADE"
    assert out.size_multiplier == 0


def test_fragile_is_tiny_shadow_only():
    out = apply_knowledge_stress_gate(_a("FRAGILE"), Decimal("0.4"))
    assert out.action == "REDUCE"
    assert out.size_multiplier == Decimal("0.025")


def test_stress_gate_never_increases_upstream():
    out = apply_knowledge_stress_gate(_a("RESILIENT"), Decimal("0.01"))
    assert out.action == "ALLOW"
    assert out.size_multiplier == Decimal("0.01")
