from decimal import Decimal

from veto_intelligence.cross_asset_conditional_edge_guard import assess_conditional_residual_edge
from veto_intelligence.cross_asset_conditional_residuals import ConditionalResidualDistribution, ResidualCondition
from veto_intelligence.cross_asset_residual_distribution import ResidualMoveDistribution


def conditional(scope: str, *, p10="1", p50="5", cont="0.72", rev="0.10", conf="0.80"):
    dist = ResidualMoveDistribution(
        "BTC", "ETH", 60, Decimal(p10), Decimal(p50), Decimal("9"), Decimal(p50),
        Decimal(cont), Decimal(rev), Decimal("2"), Decimal(conf)
    )
    depth = {"EXACT": 0, "DROP_IMPULSE": 1, "DROP_SESSION_IMPULSE": 2,
             "DROP_LIQUIDITY_SESSION_IMPULSE": 3, "EVENT_ONLY": 4, "GLOBAL_BACKOFF": 5}[scope]
    return ConditionalResidualDistribution(
        "BTC", "ETH", ResidualCondition("FOMC", "HIGH", "THIN", "US", "LARGE"),
        scope, 30 if scope == "EXACT" else 4, 60, depth, Decimal("1"), dist, "test"
    )


def test_exact_slice_can_be_robust_at_normal_thresholds():
    decision = assess_conditional_residual_edge(conditional("EXACT"), execution_cost_bps=Decimal("2"))
    assert decision.state == "ROBUST"


def test_event_only_requires_stronger_edge_than_exact():
    exact = assess_conditional_residual_edge(conditional("EXACT", p50="4.5", cont="0.68", rev="0.18"), execution_cost_bps=Decimal("2"))
    event_only = assess_conditional_residual_edge(conditional("EVENT_ONLY", p50="4.5", cont="0.68", rev="0.18"), execution_cost_bps=Decimal("2"))
    assert exact.state in {"ROBUST", "THIN"}
    assert event_only.state == "THIN"


def test_deep_backoff_high_reversal_is_not_robust():
    decision = assess_conditional_residual_edge(
        conditional("DROP_LIQUIDITY_SESSION_IMPULSE", p50="6", cont="0.70", rev="0.30"),
        execution_cost_bps=Decimal("2"),
    )
    assert decision.state == "THIN"


def test_global_backoff_is_insufficient_even_with_pretty_distribution():
    decision = assess_conditional_residual_edge(
        conditional("GLOBAL_BACKOFF", p10="3", p50="10", cont="0.90", rev="0.02", conf="0.95"),
        execution_cost_bps=Decimal("1"),
    )
    assert decision.state == "INSUFFICIENT"
    assert decision.size_multiplier == 0
