from decimal import Decimal

from veto_intelligence.cross_asset_experiment_capital_allocator import ResearchCapitalRequest
from veto_intelligence.cross_asset_research_cluster_guard import ResearchRiskFingerprint
from veto_intelligence.cross_asset_research_portfolio_governor import govern_research_portfolio


def request(exp, family, status="ACTIVE"):
    return ResearchCapitalRequest(
        experiment_id=exp,
        family_id=family,
        requested_multiplier=Decimal("0.05"),
        upstream_cap=Decimal("0.05"),
        posterior_superiority=Decimal("0.98"),
        expected_net_edge_bps=Decimal("4"),
        reliability=Decimal("0.9"),
        independent_periods=5,
        status=status,
    )


def fp(exp, symbol="BTCUSDT", regime="FOMC", entry="BREAKOUT", execution="EVENT"):
    return ResearchRiskFingerprint(exp, symbol, regime, entry, execution)


def final_by_id(decision):
    return {x.experiment_id: x for x in decision.final_allocations}


def test_governor_enforces_global_budget_then_cluster_cap():
    decision = govern_research_portfolio(
        [request("a", "f1"), request("b", "f2"), request("c", "f3")],
        [fp("a"), fp("b"), fp("c", symbol="ETHUSDT")],
        global_budget=Decimal("0.15"),
        cluster_cap=Decimal("0.06"),
    )
    allocations = final_by_id(decision)
    assert allocations["a"].final_multiplier + allocations["b"].final_multiplier == Decimal("0.06")
    assert allocations["c"].final_multiplier == Decimal("0.05")
    assert decision.final_total_multiplier == Decimal("0.11")


def test_missing_fingerprint_zeroes_final_cap():
    decision = govern_research_portfolio([request("a", "f1")], [])
    assert final_by_id(decision)["a"].final_multiplier == Decimal("0")


def test_harm_experiment_remains_zero_through_composition():
    decision = govern_research_portfolio([request("a", "f1", status="HARM")], [fp("a")])
    assert final_by_id(decision)["a"].final_multiplier == Decimal("0")


def test_final_total_never_exceeds_global_budget():
    decision = govern_research_portfolio(
        [request(str(i), f"f{i}") for i in range(10)],
        [fp(str(i), symbol=f"SYM{i}") for i in range(10)],
        global_budget=Decimal("0.12"),
    )
    assert decision.final_total_multiplier <= Decimal("0.12")
