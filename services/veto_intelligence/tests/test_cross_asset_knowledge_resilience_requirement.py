from decimal import Decimal

from veto_intelligence.cross_asset_knowledge_resilience_requirement import evaluate_knowledge_resilience
from veto_intelligence.cross_asset_knowledge_stress_testing import KnowledgeStressAssessment


def _a(scenario_id: str, verdict: str) -> KnowledgeStressAssessment:
    return KnowledgeStressAssessment(scenario_id, verdict, (), (), (), Decimal("0"), Decimal("0"), Decimal("0"), "x")


def test_missing_required_scenario_fails_closed():
    out = evaluate_knowledge_resilience([_a("root", "RESILIENT")], ["root", "provider"])
    assert out.state == "INSUFFICIENT"
    assert out.size_multiplier == 0
    assert out.missing_scenarios == ("provider",)


def test_any_systemic_failure_blocks():
    out = evaluate_knowledge_resilience([_a("root", "RESILIENT"), _a("provider", "SYSTEMIC_FAILURE")], ["root", "provider"])
    assert out.state == "FAIL"
    assert out.size_multiplier == 0


def test_fragile_required_set_is_tiny_shadow():
    out = evaluate_knowledge_resilience([_a("root", "RESILIENT"), _a("provider", "FRAGILE")], ["root", "provider"], upstream_size_multiplier=Decimal("0.4"))
    assert out.state == "WATCH"
    assert out.size_multiplier == Decimal("0.025")


def test_all_required_scenarios_resilient_preserve_upstream_only():
    out = evaluate_knowledge_resilience([_a("root", "RESILIENT"), _a("provider", "RESILIENT")], ["root", "provider"], upstream_size_multiplier=Decimal("0.01"))
    assert out.state == "PASS"
    assert out.size_multiplier == Decimal("0.01")
