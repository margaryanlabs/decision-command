from decimal import Decimal

from veto_intelligence.cross_asset_knowledge_stress_testing import (
    KnowledgeDependency,
    KnowledgeStressScenario,
    StrategyKnowledgeExposure,
    assess_knowledge_stress,
)


def test_root_refutation_propagates_and_can_be_systemic():
    deps = [
        KnowledgeDependency("A", "B"),
        KnowledgeDependency("B", "C"),
        KnowledgeDependency("C", "D"),
    ]
    exposures = [
        StrategyKnowledgeExposure("s1", ("A",), Decimal("0.25")),
        StrategyKnowledgeExposure("s2", ("B",), Decimal("0.25")),
        StrategyKnowledgeExposure("s3", ("C",), Decimal("0.25")),
        StrategyKnowledgeExposure("s4", ("D",), Decimal("0.25")),
    ]
    out = assess_knowledge_stress(KnowledgeStressScenario("x", "ROOT_REFUTED", ("A",)), deps, exposures)
    assert out.verdict == "SYSTEMIC_FAILURE"
    assert out.affected_hypotheses == ("A", "B", "C", "D")
    assert out.strategy_disable_fraction == Decimal("1")


def test_leaf_failure_can_be_resilient():
    deps = [KnowledgeDependency("A", "B"), KnowledgeDependency("B", "C")]
    exposures = [
        StrategyKnowledgeExposure("s1", ("A",), Decimal("0.7")),
        StrategyKnowledgeExposure("s2", ("C",), Decimal("0.1")),
        StrategyKnowledgeExposure("s3", ("A",), Decimal("0.2")),
    ]
    out = assess_knowledge_stress(KnowledgeStressScenario("x", "ROOT_REFUTED", ("C",)), deps, exposures)
    assert out.verdict == "RESILIENT"
    assert out.disabled_strategies == ("s2",)


def test_provider_failure_maps_into_hypotheses():
    exposures = [
        StrategyKnowledgeExposure("s1", ("macro",), Decimal("0.6")),
        StrategyKnowledgeExposure("s2", ("crypto",), Decimal("0.4")),
    ]
    out = assess_knowledge_stress(
        KnowledgeStressScenario("x", "PROVIDER_LOSS", (), failed_provider_groups=("macro_provider",)),
        [],
        exposures,
        provider_to_hypotheses={"macro_provider": {"macro"}},
    )
    assert out.verdict == "SYSTEMIC_FAILURE"
    assert out.disabled_strategies == ("s1",)
    assert out.lost_risk_fraction == Decimal("0.6")


def test_duplicate_strategy_ids_fail_closed():
    exposures = [
        StrategyKnowledgeExposure("dup", ("A",), Decimal("0.2")),
        StrategyKnowledgeExposure("dup", ("B",), Decimal("0.3")),
    ]
    out = assess_knowledge_stress(KnowledgeStressScenario("x", "MULTI_ROOT_FAILURE", ("A",)), [], exposures)
    assert out.verdict == "SYSTEMIC_FAILURE"
    assert out.strategy_disable_fraction == Decimal("1")
