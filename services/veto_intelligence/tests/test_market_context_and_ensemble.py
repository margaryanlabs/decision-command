from decimal import Decimal

from veto_intelligence.market_context_encoder import MarketContextInput, encode_market_context
from veto_intelligence.ensemble_policy_arbiter import EnsembleVote, arbitrate_policy_votes


def test_extreme_thin_market_is_dislocated():
    ctx = encode_market_context(MarketContextInput(
        returns_bps=[Decimal(x) for x in ["0","30","-25","28","-31","26","-29","27"]],
        spread_bps=Decimal("22"),
        visible_depth_usd=Decimal("20000"),
        order_book_imbalance=Decimal("0.1"),
        trade_intensity_per_minute=Decimal("50"),
        utc_hour=14,
    ))
    assert ctx.volatility_bucket == "EXTREME"
    assert ctx.liquidity_bucket == "THIN"
    assert ctx.microstructure_bucket == "DISLOCATED"
    assert ctx.session_bucket == "US"
    assert ctx.confidence < Decimal("0.5")


def test_balanced_deep_market_context():
    ctx = encode_market_context(MarketContextInput(
        returns_bps=[Decimal(x) for x in ["1","2","-1","0","1","-2","1","0","2","-1"]],
        spread_bps=Decimal("2"),
        visible_depth_usd=Decimal("800000"),
        order_book_imbalance=Decimal("0.05"),
        trade_intensity_per_minute=Decimal("30"),
        utc_hour=8,
    ))
    assert ctx.liquidity_bucket == "DEEP"
    assert ctx.microstructure_bucket == "BALANCED"
    assert ctx.session_bucket == "EUROPE"


def test_conflicting_trade_and_no_trade_votes_fail_closed():
    result = arbitrate_policy_votes([
        EnsembleVote("p1", "SCALP", Decimal("0.8"), Decimal("0.9"), Decimal("1")),
        EnsembleVote("p2", "NO_TRADE", Decimal("0.7"), Decimal("0.8"), Decimal("1")),
    ])
    assert result.decision == "NO_TRADE"


def test_close_scalp_intraday_vote_fails_closed():
    result = arbitrate_policy_votes([
        EnsembleVote("p1", "SCALP", Decimal("0.70"), Decimal("0.80"), Decimal("1")),
        EnsembleVote("p2", "INTRADAY", Decimal("0.68"), Decimal("0.80"), Decimal("1")),
    ], min_margin=Decimal("0.10"))
    assert result.decision == "NO_TRADE"


def test_clear_consensus_selects_horizon_and_smallest_cap():
    result = arbitrate_policy_votes([
        EnsembleVote("p1", "SCALP", Decimal("0.9"), Decimal("0.9"), Decimal("1")),
        EnsembleVote("p2", "SCALP", Decimal("0.8"), Decimal("0.9"), Decimal("0.5")),
        EnsembleVote("p3", "INTRADAY", Decimal("0.4"), Decimal("0.6"), Decimal("0.2")),
    ])
    assert result.decision == "SCALP"
    assert result.allocation_cap == Decimal("0.5")
