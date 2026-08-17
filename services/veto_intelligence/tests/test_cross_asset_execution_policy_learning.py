from decimal import Decimal

from veto_intelligence.cross_asset_execution_policy_learning import AttributionOutcome, learn_execution_policy


def outcomes(driver, n=10, venue="Binance"):
    return [AttributionOutcome(f"g{i}", venue, driver, Decimal("5"), f"p{i}") for i in range(n)]


def test_market_impact_dominance_restricts_participation():
    r = learn_execution_policy(outcomes("MARKET_IMPACT", 10))
    assert r.state == "RESTRICT"
    assert r.participation_multiplier == Decimal("0.50")
    assert r.routing_diversification_required is True


def test_latency_dominance_adds_penalty():
    r = learn_execution_policy(outcomes("LATENCY", 10, "Bybit"))
    assert r.venue_latency_penalty_bps == Decimal("2.0")


def test_recovery_dominance_tightens_reconciliation():
    r = learn_execution_policy(outcomes("RECOVERY", 10))
    assert r.recovery_strictness_multiplier == Decimal("2.0")
    assert r.participation_multiplier < Decimal("1")


def test_mixed_non_dominant_history_is_stable():
    xs = []
    drivers = ["MARKET_IMPACT", "LATENCY", "SPREAD", "FEES"] * 3
    for i, d in enumerate(drivers):
        xs.append(AttributionOutcome(f"g{i}", "Binance", d, Decimal("3"), f"p{i}"))
    r = learn_execution_policy(xs)
    assert r.state == "STABLE"


def test_routing_benefit_does_not_make_policy_more_aggressive():
    r = learn_execution_policy(outcomes("ROUTING_BENEFIT", 10))
    assert r.state == "STABLE"
    assert r.participation_multiplier == Decimal("1")


def test_thin_history_is_insufficient():
    r = learn_execution_policy(outcomes("MARKET_IMPACT", 4))
    assert r.state == "INSUFFICIENT"


def test_duplicate_provenance_blocks_learning():
    xs = outcomes("MARKET_IMPACT", 8)
    xs[1] = AttributionOutcome("g1", "Binance", "MARKET_IMPACT", Decimal("5"), xs[0].provenance_hash)
    r = learn_execution_policy(xs)
    assert r.state == "BLOCKED"
    assert r.participation_multiplier == 0
