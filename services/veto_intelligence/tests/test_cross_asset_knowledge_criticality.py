from decimal import Decimal

from veto_intelligence.cross_asset_knowledge_criticality import (
    StrategyKnowledgeDependency,
    assess_knowledge_criticality,
)
from veto_intelligence.cross_asset_research_knowledge_graph import KnowledgeEdge, KnowledgeNode


def node(hid: str, confidence: str = "0.9") -> KnowledgeNode:
    return KnowledgeNode(hid, "CTX", "SUPPORTED", Decimal("1"), Decimal("0"), Decimal(confidence), (), (), None)


def test_low_criticality_leaf_gets_looser_monitoring():
    n = node("leaf")
    a = assess_knowledge_criticality(n, [n], [], [])
    assert a.state == "LOW"
    assert a.transitive_downstream_claims == 0
    assert a.max_revalidation_age_hours == 72


def test_systemic_root_counts_transitive_claims_and_strategies():
    nodes = [node("root")] + [node(f"h{i}") for i in range(1, 14)]
    edges = [KnowledgeEdge("h1", "root", "DEPENDS_ON", Decimal("1"), "CTX")]
    edges += [KnowledgeEdge(f"h{i}", f"h{i-1}", "DEPENDS_ON", Decimal("1"), "CTX") for i in range(2, 14)]
    deps = [
        StrategyKnowledgeDependency(f"s{i}", (f"h{min(i + 1, 13)}",), Decimal("0.25"))
        for i in range(10)
    ]
    a = assess_knowledge_criticality(nodes[0], nodes, edges, deps)
    assert a.state == "SYSTEMIC"
    assert a.transitive_downstream_claims == 13
    assert a.dependent_strategies == 10
    assert a.max_drift_tolerance == Decimal("0.05")
    assert a.required_independent_windows == 6


def test_context_isolation_prevents_false_blast_radius():
    root = node("root")
    other = KnowledgeNode("other", "OTHER", "SUPPORTED", Decimal("1"), Decimal("0"), Decimal("0.9"), (), (), None)
    edge = KnowledgeEdge("other", "root", "DEPENDS_ON", Decimal("1"), "OTHER")
    a = assess_knowledge_criticality(root, [root, other], [edge], [])
    assert a.transitive_downstream_claims == 0


def test_duplicate_strategy_ids_do_not_double_count_risk():
    root, child = node("root"), node("child")
    edge = KnowledgeEdge("child", "root", "DEPENDS_ON", Decimal("1"), "CTX")
    deps = [
        StrategyKnowledgeDependency("same", ("child",), Decimal("0.2")),
        StrategyKnowledgeDependency("same", ("root",), Decimal("0.7")),
    ]
    a = assess_knowledge_criticality(root, [root, child], [edge], deps)
    assert a.dependent_strategies == 1
    assert a.dependent_risk_weight == Decimal("0.7")
