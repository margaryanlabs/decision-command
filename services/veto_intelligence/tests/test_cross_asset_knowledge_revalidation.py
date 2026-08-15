from decimal import Decimal

from veto_intelligence.cross_asset_knowledge_revalidation import (
    RevalidationDecision,
    RevalidationEvidence,
    assess_revalidation,
    promote_revalidated_hypothesis,
    validate_recovery_order,
)
from veto_intelligence.cross_asset_knowledge_strategy_recovery_gate import gate_strategy_recovery


def ev(h="H", samples=60, windows=4, posterior="0.95", holdout=True, temporal=True, provenance=True):
    return RevalidationEvidence(h, samples, windows, Decimal(posterior), holdout, temporal, provenance)


def test_root_requires_fresh_revalidation_before_probation():
    d = assess_revalidation("A", ev(samples=20), parent_restored=True, is_root=True)
    assert d.state == "ROOT_RECOVERING"
    assert d.allowance_multiplier == 0


def test_root_enters_probation_not_restored_directly():
    d = assess_revalidation("A", ev(), parent_restored=True, is_root=True)
    assert d.state == "PROBATION"
    assert d.allowance_multiplier == Decimal("0.10")


def test_downstream_cannot_recover_before_parent_restored():
    d = assess_revalidation("B", ev("B"), parent_restored=False, is_root=False)
    assert d.state == "BLOCKED"


def test_probation_requires_large_independent_followup_to_restore():
    d = RevalidationDecision("A", "PROBATION", Decimal("0.10"), "probation")
    still = promote_revalidated_hypothesis(d, probation_samples=40, probation_windows=2, relapse_free=True, posterior_strength=Decimal("0.99"), holdout_pass=True, temporal_pass=True)
    assert still.state == "PROBATION"
    restored = promote_revalidated_hypothesis(d, probation_samples=100, probation_windows=5, relapse_free=True, posterior_strength=Decimal("0.97"), holdout_pass=True, temporal_pass=True)
    assert restored.state == "RESTORED"


def test_relapse_blocks_recovery():
    d = RevalidationDecision("A", "PROBATION", Decimal("0.10"), "probation")
    out = promote_revalidated_hypothesis(d, probation_samples=100, probation_windows=5, relapse_free=False, posterior_strength=Decimal("0.99"), holdout_pass=True, temporal_pass=True)
    assert out.state == "BLOCKED"


def test_recovery_order_is_root_to_leaf():
    decisions = [
        RevalidationDecision("A", "RESTORED", Decimal("1"), "ok"),
        RevalidationDecision("B", "PROBATION", Decimal("0.10"), "probation"),
        RevalidationDecision("C", "BLOCKED", Decimal("0"), "waiting"),
    ]
    assert validate_recovery_order(decisions, ["A", "B", "C"])
    bad = [
        RevalidationDecision("A", "PROBATION", Decimal("0.10"), "probation"),
        RevalidationDecision("B", "PROBATION", Decimal("0.10"), "probation"),
    ]
    assert not validate_recovery_order(bad, ["A", "B"])


def test_strategy_stays_no_trade_until_all_dependencies_recover():
    out = gate_strategy_recovery(
        "strat",
        ["A", "B"],
        {"A": RevalidationDecision("A", "RESTORED", Decimal("1"), "ok"), "B": RevalidationDecision("B", "DEPENDENCY_RECOVERING", Decimal("0"), "waiting")},
        upstream_size_multiplier=Decimal("0.5"),
    )
    assert out.action == "NO_TRADE"
    assert out.size_multiplier == 0


def test_strategy_probation_is_reduced_and_never_increases_upstream_cap():
    out = gate_strategy_recovery(
        "strat",
        ["A", "B"],
        {"A": RevalidationDecision("A", "RESTORED", Decimal("1"), "ok"), "B": RevalidationDecision("B", "PROBATION", Decimal("0.10"), "probation")},
        upstream_size_multiplier=Decimal("0.05"),
    )
    assert out.action == "REDUCE"
    assert out.size_multiplier == Decimal("0.05")
