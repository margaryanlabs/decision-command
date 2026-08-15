from decimal import Decimal

from veto_intelligence.offline_policy_optimizer import PolicyCandidate, PolicyEpisode, evaluate_policy_candidate, select_shadow_policy


def _episodes(train_ret: str, eval_ret: str):
    rows=[]
    for i in range(400):
        rows.append(PolicyEpisode(
            observed_at_index=i,
            strategy_mode="SCALP",
            regime_confidence=Decimal("0.9"),
            actual_net_return_bps=Decimal(train_ret if i < 300 else eval_ret),
            no_trade_return_bps=Decimal("0"),
            half_size_return_bps=Decimal(train_ret if i < 300 else eval_ret) / Decimal("2"),
        ))
    return rows


def test_rejects_in_sample_winner_that_fails_holdout():
    c=PolicyCandidate("overfit",Decimal("0.7"),Decimal("1"),Decimal("1"),Decimal("1"))
    out=evaluate_policy_candidate(c,_episodes("5","-2"))
    assert out.action == "NO_TRADE"
    assert out.eval_mean_bps < 0


def test_selects_holdout_stable_candidate():
    good=PolicyCandidate("stable",Decimal("0.7"),Decimal("1"),Decimal("1"),Decimal("1"))
    strict=PolicyCandidate("too-strict",Decimal("0.95"),Decimal("1"),Decimal("1"),Decimal("1"))
    rows=_episodes("3","2")
    out=select_shadow_policy([strict,good],rows)
    assert out is not None
    assert out.candidate.name == "stable"
    assert out.action == "ALLOW"


def test_insufficient_sample_fails_closed():
    c=PolicyCandidate("small",Decimal("0.7"),Decimal("1"),Decimal("1"),Decimal("1"))
    out=evaluate_policy_candidate(c,_episodes("2","2")[:200])
    assert out.action == "NO_TRADE"
