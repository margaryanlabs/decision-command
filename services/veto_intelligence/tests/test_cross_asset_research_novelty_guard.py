from decimal import Decimal

from veto_intelligence.cross_asset_research_novelty_guard import (
    ResearchKnowledgeTarget,
    assess_research_novelty,
)


def t(exp, keys, eff):
    return ResearchKnowledgeTarget(exp, tuple(keys), Decimal(eff), Decimal("0.05"))


def by_id(decisions):
    return {x.experiment_id: x for x in decisions}


def test_more_efficient_experiment_claims_shared_question_first():
    decisions = by_id(assess_research_novelty([
        t("fast", ["btc_fomc_beta", "btc_fomc_lag"], "0.9"),
        t("slow", ["btc_fomc_beta", "btc_fomc_lag"], "0.4"),
    ]))
    assert decisions["fast"].state == "NOVEL"
    assert decisions["slow"].state == "REDUNDANT"
    assert decisions["slow"].novelty_multiplier == Decimal("0.10")


def test_partially_overlapping_experiment_keeps_only_marginal_value():
    decisions = by_id(assess_research_novelty([
        t("first", ["a", "b"], "0.9"),
        t("second", ["b", "c"], "0.8"),
    ]))
    assert decisions["second"].state == "PARTIAL_REDUNDANCY"
    assert decisions["second"].novelty_multiplier == Decimal("0.5")


def test_distinct_question_is_not_penalized():
    decisions = by_id(assess_research_novelty([
        t("a", ["macro_beta"], "0.8"),
        t("b", ["liquidation_fill"], "0.7"),
    ]))
    assert decisions["a"].state == "NOVEL"
    assert decisions["b"].state == "NOVEL"


def test_missing_targets_fail_closed():
    decisions = by_id(assess_research_novelty([t("a", [], "0.9")]))
    assert decisions["a"].state == "INSUFFICIENT"
    assert decisions["a"].novelty_multiplier == 0


def test_duplicate_experiment_id_fails_closed_for_all_duplicates():
    decisions = [x for x in assess_research_novelty([t("dup", ["a"], "0.9"), t("dup", ["b"], "0.8")]) if x.experiment_id == "dup"]
    assert decisions
    assert all(x.state == "INSUFFICIENT" and x.novelty_multiplier == 0 for x in decisions)
