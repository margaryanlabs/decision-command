from decimal import Decimal

from veto_intelligence.cross_asset_knowledge_recursive_propagation import propagate_knowledge_dependencies
from veto_intelligence.cross_asset_research_knowledge_graph import KnowledgeEdge, KnowledgeNode


def node(hypothesis_id, state="SUPPORTED", confidence="0.9", context="BTC/FOMC"):
    return KnowledgeNode(
        hypothesis_id,
        context,
        state,
        Decimal("1"),
        Decimal("0"),
        Decimal(confidence),
        (),
        (),
        None,
    )


def edge(source, target, context="BTC/FOMC"):
    return KnowledgeEdge(source, target, "DEPENDS_ON", Decimal("1"), context)


def test_refutation_propagates_multiple_hops():
    result = propagate_knowledge_dependencies(
        [
            node("macro_origin", "REFUTED", "0.95"),
            node("btc_window"),
            node("eth_residual"),
            node("sol_residual"),
        ],
        [
            edge("macro_origin", "btc_window"),
            edge("btc_window", "eth_residual"),
            edge("eth_residual", "sol_residual"),
        ],
        context_key="BTC/FOMC",
    )
    assert "btc_window" in result.invalidated_hypotheses
    assert "eth_residual" in result.invalidated_hypotheses
    assert "sol_residual" in result.invalidated_hypotheses


def test_contested_root_degrades_downstream_chain():
    result = propagate_knowledge_dependencies(
        [node("root", "CONTESTED", "0.7"), node("child", "SUPPORTED", "0.9")],
        [edge("root", "child")],
        context_key="BTC/FOMC",
    )
    assessment = {a.hypothesis_id: a for a in result.assessments}["child"]
    assert assessment.state in {"DEGRADED", "UNRESOLVED"}
    assert assessment.effective_confidence < Decimal("0.9")


def test_cycle_is_fail_closed():
    result = propagate_knowledge_dependencies(
        [node("a"), node("b"), node("c")],
        [edge("a", "b"), edge("b", "c"), edge("c", "a")],
        context_key="BTC/FOMC",
    )
    assert result.cycles_detected
    assert set(result.invalidated_hypotheses) == {"a", "b", "c"}


def test_other_context_does_not_contaminate_propagation():
    result = propagate_knowledge_dependencies(
        [node("root", "REFUTED"), node("child")],
        [edge("root", "child", context="ETH/NORMAL")],
        context_key="BTC/FOMC",
    )
    assessments = {a.hypothesis_id: a for a in result.assessments}
    assert assessments["child"].state == "VALID"
