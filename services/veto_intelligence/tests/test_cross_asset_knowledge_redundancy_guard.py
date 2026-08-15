from decimal import Decimal

from veto_intelligence.cross_asset_knowledge_criticality import KnowledgeCriticalityAssessment
from veto_intelligence.cross_asset_knowledge_redundancy_guard import IndependentSupportPath, assess_knowledge_redundancy
from veto_intelligence.cross_asset_research_knowledge_graph import KnowledgeNode


def crit(state: str):
    return KnowledgeCriticalityAssessment("h", "CTX", state, 1, 6, 4, Decimal("1"), Decimal("0.8"), Decimal("0.05"), 6, 6, "x")


def node():
    return KnowledgeNode("h", "CTX", "SUPPORTED", Decimal("1"), Decimal("0"), Decimal("0.95"), (), (), None)


def p(group: str, c: str = "0.9"):
    return IndependentSupportPath("h", group, Decimal(c), "CTX")


def test_systemic_single_support_path_blocks():
    a = assess_knowledge_redundancy(crit("SYSTEMIC"), node(), [p("venue-data")])
    assert a.state == "SINGLE_POINT"
    assert a.research_cap_multiplier == 0


def test_systemic_three_strong_groups_is_resilient():
    a = assess_knowledge_redundancy(crit("SYSTEMIC"), node(), [p("venue"), p("macro"), p("outcome")])
    assert a.state == "RESILIENT"
    assert a.research_cap_multiplier == 1


def test_high_requires_two_groups():
    assert assess_knowledge_redundancy(crit("HIGH"), node(), [p("a")]).state == "SINGLE_POINT"
    assert assess_knowledge_redundancy(crit("HIGH"), node(), [p("a"), p("b")]).state == "RESILIENT"


def test_weak_secondary_path_is_thin():
    a = assess_knowledge_redundancy(crit("HIGH"), node(), [p("a", "0.95"), p("b", "0.6")])
    assert a.state == "THIN"
    assert a.research_cap_multiplier == Decimal("0.10")
