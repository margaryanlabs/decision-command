from veto_intelligence.cross_asset_policy_learning_context_isolation import ContextExecutionOutcome, ContextKey, assess_context_isolated_learning


def make_outcome(i, ctx, driver="NONE"):
    return ContextExecutionOutcome(f"g{i}", ctx, driver, f"p{i}")


def test_clean_normal_context_does_not_heal_fomc_thin_context():
    normal = ContextKey("BTCUSDT", "Binance", "NORMAL", "DEEP", "US")
    fomc = ContextKey("BTCUSDT", "Binance", "FOMC", "THIN", "US")
    xs = [make_outcome(i, normal, "NONE") for i in range(20)]
    xs += [make_outcome(100+i, fomc, "MARKET_IMPACT") for i in range(8)]
    r = assess_context_isolated_learning(xs, target_context=fomc)
    assert r.state == "RESTRICT"
    assert r.matching_groups == 8


def test_other_symbol_and_venue_are_isolated():
    btc = ContextKey("BTCUSDT", "Binance", "NORMAL", "DEEP", "US")
    eth = ContextKey("ETHUSDT", "OKX", "NORMAL", "DEEP", "US")
    xs = [make_outcome(i, btc, "NONE") for i in range(20)]
    xs += [make_outcome(100+i, eth, "RECOVERY") for i in range(8)]
    r = assess_context_isolated_learning(xs, target_context=eth)
    assert r.state == "RESTRICT"


def test_exact_context_stable_when_adverse_share_low():
    ctx = ContextKey("BTCUSDT", "Binance", "NORMAL", "DEEP", "ASIA")
    xs = [make_outcome(i, ctx, "NONE") for i in range(8)]
    r = assess_context_isolated_learning(xs, target_context=ctx)
    assert r.state == "STABLE"
    assert r.participation_multiplier == 1


def test_exact_context_adapts_on_material_adverse_share():
    ctx = ContextKey("BTCUSDT", "Bybit", "NORMAL", "DEEP", "EU")
    xs = [make_outcome(i, ctx, "MARKET_IMPACT" if i < 3 else "NONE") for i in range(8)]
    r = assess_context_isolated_learning(xs, target_context=ctx)
    assert r.state == "ADAPT"
    assert r.participation_multiplier < 1


def test_thin_exact_context_is_insufficient_even_with_large_other_history():
    target = ContextKey("BTCUSDT", "Binance", "FOMC", "THIN", "US")
    other = ContextKey("BTCUSDT", "Binance", "NORMAL", "DEEP", "US")
    xs = [make_outcome(i, other, "NONE") for i in range(100)]
    xs += [make_outcome(200+i, target, "NONE") for i in range(3)]
    r = assess_context_isolated_learning(xs, target_context=target)
    assert r.state == "INSUFFICIENT"
    assert r.participation_multiplier == 0


def test_duplicate_provenance_contaminates_globally():
    ctx = ContextKey("BTCUSDT", "Binance", "NORMAL", "DEEP", "US")
    xs = [make_outcome(i, ctx, "NONE") for i in range(8)]
    xs[1] = ContextExecutionOutcome("g1", ctx, "NONE", xs[0].provenance_hash)
    r = assess_context_isolated_learning(xs, target_context=ctx)
    assert r.state == "CONTAMINATED"
    assert r.participation_multiplier == 0
