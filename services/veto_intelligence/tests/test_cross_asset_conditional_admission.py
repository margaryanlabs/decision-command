from decimal import Decimal

from veto_intelligence.cross_asset_conditional_admission import assess_conditional_residual_admission
from veto_intelligence.cross_asset_conditional_residuals import (
    ConditionalResidualDistribution,
    ResidualCondition,
)
from veto_intelligence.cross_asset_residual_distribution import ResidualMoveDistribution
from veto_intelligence.cross_asset_residual_gate import ResidualAdmissionDecision


def conditional(scope: str, *, exact_n: int = 30, selected_n: int = 40, penalty: str = "1") -> ConditionalResidualDistribution:
    dist = ResidualMoveDistribution(
        "BTC", "ETH", selected_n, Decimal("1"), Decimal("5"), Decimal("9"), Decimal("5"),
        Decimal("0.7"), Decimal("0.1"), Decimal("2"), Decimal("0.8")
    )
    depth = {
        "EXACT": 0,
        "DROP_IMPULSE": 1,
        "DROP_SESSION_IMPULSE": 2,
        "DROP_LIQUIDITY_SESSION_IMPULSE": 3,
        "EVENT_ONLY": 4,
        "GLOBAL_BACKOFF": 5,
    }[scope]
    return ConditionalResidualDistribution(
        "BTC", "ETH", ResidualCondition("FOMC", "HIGH", "THIN", "US", "LARGE"),
        scope, exact_n, selected_n, depth, Decimal(penalty), dist, "test"
    )


def test_exact_slice_can_preserve_allow():
    base = ResidualAdmissionDecision("ALLOW", Decimal("0.8"), "base")
    decision = assess_conditional_residual_admission(base, conditional("EXACT"))
    assert decision.action == "ALLOW"
    assert decision.size_multiplier == Decimal("0.8")


def test_shallow_backoff_caps_and_reduces():
    base = ResidualAdmissionDecision("ALLOW", Decimal("0.9"), "base")
    decision = assess_conditional_residual_admission(base, conditional("DROP_IMPULSE", exact_n=4, penalty="0.85"))
    assert decision.action == "REDUCE"
    assert decision.size_multiplier == Decimal("0.65")


def test_event_only_is_micro_shadow_only():
    base = ResidualAdmissionDecision("ALLOW", Decimal("0.9"), "base")
    decision = assess_conditional_residual_admission(base, conditional("EVENT_ONLY", exact_n=0, penalty="0.40"))
    assert decision.action == "REDUCE"
    assert decision.size_multiplier == Decimal("0.10")


def test_global_backoff_fails_closed():
    base = ResidualAdmissionDecision("ALLOW", Decimal("0.9"), "base")
    decision = assess_conditional_residual_admission(base, conditional("GLOBAL_BACKOFF", exact_n=0, penalty="0.25"))
    assert decision.action == "NO_TRADE"
    assert decision.size_multiplier == 0


def test_sparse_exact_label_cannot_full_allow():
    base = ResidualAdmissionDecision("ALLOW", Decimal("0.9"), "base")
    decision = assess_conditional_residual_admission(base, conditional("EXACT", exact_n=8))
    assert decision.action == "REDUCE"
    assert decision.size_multiplier == Decimal("0.25")


def test_upstream_no_trade_cannot_be_relaxed():
    base = ResidualAdmissionDecision("NO_TRADE", Decimal("0"), "blocked upstream")
    decision = assess_conditional_residual_admission(base, conditional("EXACT"))
    assert decision.action == "NO_TRADE"
    assert decision.size_multiplier == 0
