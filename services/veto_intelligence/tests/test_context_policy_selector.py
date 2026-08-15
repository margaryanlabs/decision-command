from decimal import Decimal

from veto_intelligence.context_policy_selector import (
    ContextPolicyEvidence,
    PolicyContext,
    select_context_policy,
)


def ctx(regime="TREND"):
    return PolicyContext("BINANCE", "BTCUSDT", regime, "HIGH", "DEEP", "US")


def evidence(policy_id="p1", role="CHAMPION", regime="TREND", mean="5", recent="3"):
    return ContextPolicyEvidence(
        policy_id=policy_id,
        role=role,
        context=ctx(regime),
        holdout_windows=4,
        eval_n=300,
        eval_mean_bps=Decimal(mean),
        eval_win_rate=Decimal("0.58"),
        stability_ratio=Decimal("0.75"),
        max_drawdown_bps=Decimal("-100"),
        recent_mean_bps=Decimal(recent),
    )


def test_exact_context_champion_selected():
    result = select_context_policy(ctx(), [evidence()])
    assert result.decision == "ALLOW"
    assert result.policy_id == "p1"


def test_no_cross_regime_leakage():
    result = select_context_policy(ctx("RANGE"), [evidence(regime="TREND")])
    assert result.decision == "NO_TRADE"


def test_negative_recent_edge_blocks_old_champion():
    result = select_context_policy(ctx(), [evidence(recent="-1")])
    assert result.decision == "NO_TRADE"


def test_challenger_is_shadow_reduced_only():
    result = select_context_policy(ctx(), [evidence(role="CHALLENGER")])
    assert result.decision == "REDUCE"
    assert result.allocation_cap == Decimal("0.10")
