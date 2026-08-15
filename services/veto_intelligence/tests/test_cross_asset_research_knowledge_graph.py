from decimal import Decimal

from veto_intelligence.cross_asset_knowledge_question_generator import generate_questions_from_knowledge
from veto_intelligence.cross_asset_research_knowledge_graph import KnowledgeEvidence, build_knowledge_node


def ev(eid, direction, posterior="0.95", effect="3", periods=5, prov=None):
    return KnowledgeEvidence(eid, "h1", "exp1", "BTC:FOMC:HIGH_VOL", direction, Decimal(posterior), Decimal(effect), periods, prov or eid)


def test_supported_claim_requires_weighted_evidence():
    node = build_knowledge_node("h1", "BTC:FOMC:HIGH_VOL", [ev("a", "SUPPORT"), ev("b", "SUPPORT")])
    assert node.state == "SUPPORTED"
    assert node.confidence > 0


def test_conflicting_evidence_remains_contested():
    node = build_knowledge_node("h1", "BTC:FOMC:HIGH_VOL", [ev("a", "SUPPORT"), ev("b", "REFUTE")])
    assert node.state == "CONTESTED"


def test_duplicate_provenance_fails_closed():
    node = build_knowledge_node("h1", "BTC:FOMC:HIGH_VOL", [ev("a", "SUPPORT", prov="same"), ev("b", "SUPPORT", prov="same")])
    assert node.state == "UNRESOLVED"
    assert node.confidence == 0


def test_wrong_context_evidence_is_not_counted():
    foreign = KnowledgeEvidence("x", "h1", "exp2", "BTC:NORMAL", "SUPPORT", Decimal("0.99"), Decimal("5"), 5, "x")
    node = build_knowledge_node("h1", "BTC:FOMC:HIGH_VOL", [foreign])
    assert node.state == "UNRESOLVED"


def test_contested_node_generates_high_priority_question():
    node = build_knowledge_node("h1", "BTC:FOMC:HIGH_VOL", [ev("a", "SUPPORT"), ev("b", "REFUTE")])
    qs = generate_questions_from_knowledge([node], decision_impact_by_hypothesis={"h1": Decimal("0.9")})
    assert len(qs) == 1
    assert qs[0].reason == "CONTESTED"
    assert qs[0].priority_score > Decimal("0.5")


def test_stable_supported_node_does_not_create_question_without_drift():
    node = build_knowledge_node("h1", "BTC:FOMC:HIGH_VOL", [ev("a", "SUPPORT"), ev("b", "SUPPORT")])
    qs = generate_questions_from_knowledge([node], decision_impact_by_hypothesis={"h1": Decimal("1")})
    assert qs == ()


def test_context_drift_reopens_supported_knowledge():
    node = build_knowledge_node("h1", "BTC:FOMC:HIGH_VOL", [ev("a", "SUPPORT"), ev("b", "SUPPORT")])
    qs = generate_questions_from_knowledge(
        [node],
        decision_impact_by_hypothesis={"h1": Decimal("1")},
        context_drift={("h1", "BTC:FOMC:HIGH_VOL")},
    )
    assert len(qs) == 1
    assert qs[0].reason == "CONTEXT_DRIFT"
