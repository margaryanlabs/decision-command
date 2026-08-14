from decimal import Decimal

from veto_intelligence.meta_strategy_allocator import StrategyCandidate, allocate_champion_risk


def test_allocator_never_exceeds_total_budget():
    candidates = [
        StrategyCandidate("btc-scalp", "BTCUSDT", Decimal("8"), Decimal("20"), Decimal("0.8"), Decimal("600")),
        StrategyCandidate("eth-intra", "ETHUSDT", Decimal("10"), Decimal("25"), Decimal("0.85"), Decimal("600")),
        StrategyCandidate("sol-scalp", "SOLUSDT", Decimal("7"), Decimal("30"), Decimal("0.75"), Decimal("500")),
    ]
    allocations = allocate_champion_risk(
        candidates=candidates,
        total_risk_budget_usd=Decimal("1000"),
        correlations={("BTCUSDT", "ETHUSDT"): Decimal("0.85"), ("BTCUSDT", "SOLUSDT"): Decimal("0.8")},
    )
    assert sum((a.allocated_risk_usd for a in allocations), Decimal("0")) <= Decimal("1000")


def test_correlated_candidate_is_penalized():
    candidates = [
        StrategyCandidate("btc", "BTCUSDT", Decimal("10"), Decimal("20"), Decimal("0.9"), Decimal("500")),
        StrategyCandidate("eth", "ETHUSDT", Decimal("10"), Decimal("20"), Decimal("0.9"), Decimal("500")),
        StrategyCandidate("gold", "XAUUSD", Decimal("10"), Decimal("20"), Decimal("0.9"), Decimal("500")),
    ]
    allocations = {a.key: a for a in allocate_champion_risk(
        candidates=candidates,
        total_risk_budget_usd=Decimal("900"),
        correlations={("BTCUSDT", "ETHUSDT"): Decimal("0.95"), ("BTCUSDT", "XAUUSD"): Decimal("0.05"), ("ETHUSDT", "XAUUSD"): Decimal("0.05")},
    )}
    assert allocations["gold"].score > allocations["btc"].score
    assert allocations["gold"].score > allocations["eth"].score


def test_negative_edge_candidate_receives_no_capital():
    candidates = [
        StrategyCandidate("bad", "BTCUSDT", Decimal("-1"), Decimal("10"), Decimal("0.9"), Decimal("500")),
        StrategyCandidate("good", "XAUUSD", Decimal("5"), Decimal("10"), Decimal("0.8"), Decimal("500")),
    ]
    allocations = allocate_champion_risk(candidates=candidates,total_risk_budget_usd=Decimal("500"),correlations={})
    assert [a.key for a in allocations] == ["good"]
