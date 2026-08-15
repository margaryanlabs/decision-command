from decimal import Decimal

from veto_intelligence.cross_asset_knowledge_dependency_invalidation import assess_dependency_chain
from veto_intelligence.cross_asset_knowledge_strategy_gate import (
    StrategyKnowledgeRequirement,
    apply_knowledge_strategy_gate,
)
from veto_intelligence.cross_asset_research_knowledge_graph import KnowledgeEdge, KnowledgeNode


def node(hypothesis_id, state, confidence="0.8", context="BTC/FOMC"):
    return KnowledgeNode(
        hypothesis_id=hypothesis_id,
        context_key=context,
        state=state,
        support_weight=Decimal("1"),
        refute_weight=Decimal("0"),
        confidence=Decimal(confidence),
        supporting_evidence_ids=(),
        refuting_evidence_ids=(),
        unresolved_reason=None,
    )


def dep(source, target, confidence="1", context="BTC/FOMC"):
    return KnowledgeEdge(source, target, "DEPENDS_ON", Decimal(confidence), context)


def test_refuted_hard_dependency_invalidates_downstream_claim():
    target = node("eth_residual", "SUPPORTED", "0.9")
    base = node("btc_macro_window", "REFUTED", "0.95")
    result = assess_dependency_chain(
        target,
        nodes={(base.hypothesis_id, base.context_key): base},
        edges=[dep("btc_macro_window", "eth_residual")],
    )
    assert result.state == "INVALIDATED"
    assert result.effective_confidence == 0
    assert result.blocking_dependencies == ("btc_macro_window",)


def test_missing_dependency_fails_closed():
    target = node("eth_residual", "SUPPORTED", "0.9")
    result = assess_dependency_chain(
        target,
        nodes={},
        edges=[dep("btc_macro_window", "eth_residual")],
    )
    assert result.state == "INVALIDATED"
    assert result.effective_confidence == 0


def test_contested_dependency_reduces_confidence():
    target = node("eth_residual", "SUPPORTED", "0.9")
    base = node("btc_macro_window", "CONTESTED", "0.6")
    result = assess_dependency_chain(
        target,
        nodes={(base.hypothesis_id, base.context_key): base},
        edges=[dep("btc_macro_window", "eth_residual", "0.8")],
    )
    assert result.state in {"DEGRADED", "UNRESOLVED"}
    assert result.effective_confidence < Decimal("0.9")


def test_supported_dependency_never_boosts_target_confidence():
    target = node("eth_residual", "SUPPORTED", "0.55")
    base = node("btc_macro_window", "SUPPORTED", "0.99")
    result = assess_dependency_chain(
        target,
        nodes={(base.hypothesis_id, base.context_key): base},
        edges=[dep("btc_macro_window", "eth_residual")],
    )
    assert result.state == "VALID"
    assert result.effective_confidence == Decimal("0.55")


def test_refuted_dependency_blocks_strategy():
    target = node("eth_residual", "SUPPORTED", "0.9")
    base = node("btc_macro_window", "REFUTED", "0.95")
    assessment = assess_dependency_chain(
        target,
        nodes={(base.hypothesis_id, base.context_key): base},
        edges=[dep("btc_macro_window", "eth_residual")],
    )
    decision = apply_knowledge_strategy_gate(
        "macro_eth",
        [StrategyKnowledgeRequirement("macro_eth", "eth_residual", "BTC/FOMC", True)],
        [assessment],
        upstream_cap=Decimal("0.7"),
    )
    assert decision.action == "NO_TRADE"
    assert decision.size_multiplier == 0


def test_degraded_dependency_only_allows_reduced_size():
    target = node("eth_residual", "SUPPORTED", "0.9")
    base = node("btc_macro_window", "CONTESTED", "0.7")
    assessment = assess_dependency_chain(
        target,
        nodes={(base.hypothesis_id, base.context_key): base},
        edges=[dep("btc_macro_window", "eth_residual", "0.5")],
    )
    decision = apply_knowledge_strategy_gate(
        "macro_eth",
        [StrategyKnowledgeRequirement("macro_eth", "eth_residual", "BTC/FOMC", True)],
        [assessment],
        upstream_cap=Decimal("0.6"),
        degraded_cap=Decimal("0.25"),
    )
    assert decision.action == "REDUCE"
    assert decision.size_multiplier <= Decimal("0.25")


def test_missing_strategy_requirement_blocks():
    decision = apply_knowledge_strategy_gate("unknown", [], [], upstream_cap=Decimal("1"))
    assert decision.action == "NO_TRADE"
    assert decision.size_multiplier == 0
