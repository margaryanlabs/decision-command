from decimal import Decimal

from veto_intelligence.context_policy_runtime import PolicyProposal, run_shadow_context_policy
from veto_intelligence.context_policy_selector import ContextPolicyEvidence, PolicyContext
from veto_intelligence.market_context_encoder import MarketContextInput


def market(spread="2", depth="900000"):
    return MarketContextInput(
        returns_bps=[Decimal(x) for x in ["1","2","-1","0","1","-2","1","0","2","-1"]] * 6,
        spread_bps=Decimal(spread),
        visible_depth_usd=Decimal(depth),
        order_book_imbalance=Decimal("0.1"),
        trade_intensity_per_minute=Decimal("30"),
        utc_hour=14,
    )


def ev(policy_id: str):
    return ContextPolicyEvidence(
        policy_id=policy_id,
        role="CHAMPION",
        context=PolicyContext("BINANCE", "BTCUSDT", "TREND", "LOW", "DEEP", "US"),
        holdout_windows=4,
        eval_n=300,
        eval_mean_bps=Decimal("6"),
        eval_win_rate=Decimal("0.60"),
        stability_ratio=Decimal("0.8"),
        max_drawdown_bps=Decimal("-100"),
        recent_mean_bps=Decimal("4"),
    )


def test_runtime_selects_clear_scalp_consensus():
    result = run_shadow_context_policy(
        exchange="BINANCE",
        symbol="BTCUSDT",
        regime="TREND",
        market_input=market(),
        proposals=[PolicyProposal("p1", "SCALP", ev("p1")), PolicyProposal("p2", "SCALP", ev("p2"))],
    )
    assert result.arbitration.decision == "SCALP"


def test_dislocated_market_forces_no_trade():
    result = run_shadow_context_policy(
        exchange="BINANCE",
        symbol="BTCUSDT",
        regime="TREND",
        market_input=market(spread="25", depth="10000"),
        proposals=[PolicyProposal("p1", "SCALP", ev("p1"))],
    )
    assert result.arbitration.decision == "NO_TRADE"
